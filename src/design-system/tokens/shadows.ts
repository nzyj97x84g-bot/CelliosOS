/**
 * Purpose:
 *   Defines shadow tokens for elevation and focus hierarchy.
 *
 * Architecture:
 *   Design-system token layer.
 *
 * Notes:
 *   Shadows are intentionally subtle for enterprise readability.
 */
export const shadows = {
  none: "none",
  sm: "0 1px 2px rgba(0,0,0,0.08)",
  md: "0 4px 10px rgba(0,0,0,0.12)",
  lg: "0 10px 24px rgba(0,0,0,0.18)",
} as const;
