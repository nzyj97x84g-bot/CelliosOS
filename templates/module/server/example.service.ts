/**
 * Purpose:
 *   Starter service template for module use cases.
 *
 * Architecture:
 *   Server service layer orchestrating validation/permissions/repository/audit/events.
 *
 * Notes:
 *   Every mutation must include permission checks and audit logging.
 */
import { createExampleSchema } from "../domain/example.schemas";
import type { ExampleRepository } from "./example.repository";

export class ExampleService {
  constructor(private readonly repository: ExampleRepository) {}

  async createExample(input: unknown, ctx: unknown) {
    const parsed = createExampleSchema.parse(input);
    return this.repository.create(parsed, ctx);
  }
}
