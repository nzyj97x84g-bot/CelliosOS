/**
 * Purpose:
 *   Starter workflow helpers for state transitions.
 *
 * Architecture:
 *   Domain workflow layer (pure functions).
 *
 * Notes:
 *   Add module-specific transition rules here.
 */
export function canTransitionExample(fromStatus: string, toStatus: string): boolean {
  if (fromStatus === "draft" && toStatus === "active") return true;
  if (fromStatus === "active" && toStatus === "archived") return true;
  return false;
}
