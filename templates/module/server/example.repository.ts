/**
 * Purpose:
 *   Defines repository interface template for module data access.
 *
 * Architecture:
 *   Server repository layer abstraction.
 *
 * Notes:
 *   Hide persistence details from services/UI.
 */
import type { ExampleEntity } from "../domain/example.types";
import type { CreateExampleInput } from "../domain/example.schemas";

export interface ExampleRepository {
  list(ctx: unknown): Promise<ExampleEntity[]>;
  getById(id: string, ctx: unknown): Promise<ExampleEntity | null>;
  create(input: CreateExampleInput, ctx: unknown): Promise<ExampleEntity>;
}
