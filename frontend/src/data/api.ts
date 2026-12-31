import type { Op, OpResult, PublicUser, PullResponse, Role } from '@kasirin/shared';

export interface Account { name: string; role: Role }
export interface SetupState { needsSetup: boolean; local: boolean; accounts: Account[] }

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function createApi(base = '') {
  async function call<T>(path: string, options: { method?: string; token?: string; body?: unknown; timeout?: number } = {}): Promise<T> {
    const res = await fetch(base + path, {
      method: options.method ?? (options.body ? 'POST' : 'GET'),
      headers: {
        ...(options.body ? { 'content-type': 'application/json' } : {}),
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(options.timeout ?? 20_000),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) throw new ApiError(res.status, data?.error?.code ?? 'error', data?.error?.message ?? 'Server tidak merespons dengan benar');
    return data as T;
  }

  return {
    setupState: () => call<SetupState>('/api/setup', { timeout: 2500 }),
    setup: (name: string, pin: string) => call<{ token: string; user: PublicUser }>('/api/setup', { body: { name, pin } }),
    health: () => call<{ ok: boolean }>('/api/health', { timeout: 4000 }),
    login: (name: string, pin: string) => call<{ token: string; user: PublicUser }>('/api/auth/login', { body: { name, pin }, timeout: 6000 }),
    push: async (token: string, ops: Op[]) => (await call<{ results: OpResult[] }>('/api/sync/push', { token, body: { ops } })).results,
    pull: (token: string, cursor: number) => call<PullResponse>(`/api/sync/pull?cursor=${cursor}`, { token, timeout: 60_000 }),
    users: (token: string) => call<PublicUser[]>('/api/users', { token }),
    createUser: (token: string, body: { name: string; pin: string; role: Role }) => call<PublicUser>('/api/users', { token, body }),
    updateUser: (token: string, id: string, body: { pin?: string; active?: boolean }) => call<PublicUser>(`/api/users/${id}`, { token, body, method: 'PATCH' }),
  };
}
export type Api = ReturnType<typeof createApi>;
