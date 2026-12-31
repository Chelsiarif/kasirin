import { existsSync, readFileSync } from 'node:fs';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import type { FastifyRequest } from 'fastify';
import { applyOps } from '../application/applyOps.ts';
import type { Auth } from '../application/auth.ts';
import { pull } from '../application/pull.ts';
import { DomainError } from '../domain/errors.ts';
import type { Repository, User } from '../domain/ports.ts';

export interface ServerDeps {
  repo: Repository;
  auth: Auth;
  onChanged?: () => void;
  staticDir?: string;
  tls?: { cert: string; key: string };
  extraConnectSrc?: string[];
}

export function buildServer({ repo, auth, onChanged, staticDir, tls, extraConnectSrc = [] }: ServerDeps) {
  const app = Fastify({
    bodyLimit: 4_000_000,
    ...(tls && { https: { cert: readFileSync(tls.cert), key: readFileSync(tls.key) } }),
  });

  const csp = [
    "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
    `connect-src 'self' https://*.googleapis.com ${extraConnectSrc.join(' ')}`.trim(),
    "media-src 'self' blob:", "worker-src 'self'", "base-uri 'self'", "frame-ancestors 'none'",
  ].join('; ');
  app.addHook('onSend', async (_req, reply) => {
    reply.header('content-security-policy', csp).header('x-content-type-options', 'nosniff').header('referrer-policy', 'no-referrer');
  });

  app.setErrorHandler((error: Error & { statusCode?: number }, _req, reply) => {
    if (error instanceof DomainError) return reply.code(error.status).send({ error: { code: error.code, message: error.message } });
    const status = error.statusCode ?? 500;
    if (status >= 500) console.error(error);
    return reply.code(status).send({ error: { code: status >= 500 ? 'internal' : 'bad_request', message: status >= 500 ? 'Terjadi kesalahan server' : error.message } });
  });

  const user = (req: FastifyRequest): User => auth.authenticate((req.headers.authorization ?? '').replace(/^Bearer /, ''));
  const owner = (req: FastifyRequest): User => {
    const u = user(req);
    if (u.role !== 'owner') throw new DomainError('forbidden', 'Khusus pemilik', 403);
    return u;
  };
  const text = { type: 'string', maxLength: 100 } as const;
  const body = (required: string[], properties: object) => ({ schema: { body: { type: 'object', required, properties, additionalProperties: false } } });

  app.get('/api/health', async () => ({ ok: true, time: Date.now() }));

  // Daftar akun dan pembuatan pemilik pertama hanya untuk komputer kasir itu sendiri, bukan seluruh Wi-Fi.
  const local = (req: FastifyRequest) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.ip);
  app.get('/api/setup', async (req) => ({
    needsSetup: auth.needsSetup(),
    local: local(req),
    // Layar login hanya menampilkan pemilik; nama kasir tidak disebarkan.
    accounts: local(req) ? auth.listUsers().filter((u) => u.active && u.role === 'owner').map(({ name, role }) => ({ name, role })) : [],
  }));
  app.post('/api/setup', body(['name', 'pin'], { name: text, pin: text }), async (req) => {
    if (!local(req)) throw new DomainError('forbidden', 'Buat akun pemilik dari komputer kasir', 403);
    const { name, pin } = req.body as { name: string; pin: string };
    return auth.setup(name, pin);
  });

  app.post('/api/auth/login', body(['name', 'pin'], { name: text, pin: text }), async (req) => {
    const { name, pin } = req.body as { name: string; pin: string };
    return auth.login(name, pin);
  });

  app.get('/api/users', async (req) => { owner(req); return auth.listUsers(); });
  app.post('/api/users', body(['name', 'pin', 'role'], { name: text, pin: text, role: { enum: ['owner', 'cashier'] } }), async (req) => {
    owner(req);
    const b = req.body as { name: string; pin: string; role: 'owner' | 'cashier' };
    return auth.createUser(b.name, b.role, b.pin);
  });
  app.patch('/api/users/:id', body([], { pin: text, active: { type: 'boolean' } }), async (req) => {
    const actor = owner(req);
    return auth.updateUser(actor, (req.params as { id: string }).id, req.body as { pin?: string; active?: boolean });
  });

  app.post('/api/sync/push', body(['ops'], { ops: { type: 'array', maxItems: 100, items: { type: 'object' } } }), async (req) => {
    const actor = user(req);
    // Fastify menghapus properti tak dikenal hanya pada skema; isi op divalidasi parseOp.
    const results = applyOps(repo, actor, (req.body as { ops: unknown[] }).ops);
    onChanged?.();
    return { results };
  });

  app.get('/api/sync/pull', { schema: { querystring: { type: 'object', properties: { cursor: { type: 'integer', minimum: 0, default: 0 } } } } }, async (req) => {
    user(req);
    return pull(repo, (req.query as { cursor: number }).cursor);
  });

  if (staticDir && existsSync(staticDir)) {
    app.register(fastifyStatic, { root: staticDir });
  }
  return app;
}
