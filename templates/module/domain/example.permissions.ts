/**
 * Purpose:
 *   Starter permission constants for a module.
 *
 * Architecture:
 *   Domain/core permission bridge for module-specific actions.
 *
 * Notes:
 *   Keep action names stable once released.
 */
export const EXAMPLE_PERMISSIONS = {
  CREATE: "example.create",
  READ: "example.read",
  UPDATE: "example.update",
  DELETE: "example.delete",
} as const;
