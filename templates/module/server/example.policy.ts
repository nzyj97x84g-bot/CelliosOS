/**
 * Purpose:
 *   Starter policy file for module-specific access rules.
 *
 * Architecture:
 *   Server policy layer consumed by service/actions.
 *
 * Notes:
 *   Use this file when module requires extra contextual policy checks.
 */
export function canManageExample(_ctx: unknown): boolean {
  return true;
}
