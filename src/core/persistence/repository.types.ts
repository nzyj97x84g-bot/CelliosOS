/**
 * Purpose:
 *   Provides shared repository result contracts and base repository signatures.
 *
 * Architecture:
 *   Core persistence abstraction used by module repositories.
 *
 * Notes:
 *   Modules may extend these contracts for domain-specific operations.
 */

export type RepositoryResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; message: string };

export type PaginatedResult<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};

export interface BaseRepository<T> {
  list(): Promise<T[]>;
  getById(id: string): Promise<T | null>;
}
