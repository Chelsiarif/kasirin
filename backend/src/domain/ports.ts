import type { Changes, Collection, Role } from '@kasirin/shared';

export interface User { id: string; name: string; role: Role; pinHash: string; active: boolean; updatedAt: number }
export type Doc<K extends Collection> = Changes[K][number];
export interface ChangeRow { seq: number; collection: Collection; id: string }

export interface Repository {
  transaction<T>(fn: () => T): T;
  hasOp(id: string): boolean;
  addOp(id: string, type: string, userId: string, at: number): void;

  get<K extends Collection>(collection: K, id: string): Doc<K> | undefined;
  /** Menyimpan dokumen dan mencatatnya di log perubahan. Ledger hanya bisa ditambah. */
  save<K extends Collection>(collection: K, doc: Doc<K>): void;
  /** Catat ulang di log perubahan agar perangkat menarik versi server. */
  touch(collection: Collection, id: string): void;
  list<K extends Collection>(collection: K, sinceCreatedAt?: number): Doc<K>[];
  balances(): Record<string, number>;
  changesAfter(seq: number, limit: number): ChangeRow[];
  lastSeq(): number;

  userById(id: string): User | undefined;
  userByName(name: string): User | undefined;
  users(): User[];
  saveUser(user: User): void;

  getMeta(key: string): string | undefined;
  setMeta(key: string, value: string): void;
}

export interface PinHasher { hash(pin: string): string; verify(pin: string, hash: string): boolean }
export interface TokenSigner { sign(userId: string, expiresAt: number): string; verify(token: string, now: number): string | null }
export interface CloudMirror { write(docs: { path: string; data: object }[]): Promise<void> }
