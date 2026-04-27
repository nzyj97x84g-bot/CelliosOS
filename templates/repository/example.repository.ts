/**
 * Purpose:
 *   Starter repository template.
 *
 * Architecture:
 *   Data-access abstraction layer template.
 *
 * Notes:
 *   Implementations should hide database/integration details from callers.
 */
export interface ExampleRepository {
  list(ctx: unknown): Promise<unknown[]>;
}
