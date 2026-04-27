/**
 * Purpose:
 *   Defines starter domain types for a new module.
 *
 * Architecture:
 *   Domain layer only. No React/Next/integration imports.
 *
 * Notes:
 *   Keep types persistence-agnostic.
 */
export type ExampleStatus = "draft" | "active" | "archived";

export interface ExampleEntity {
  id: string;
  name: string;
  status: ExampleStatus;
  createdAt: string;
  updatedAt: string;
}
