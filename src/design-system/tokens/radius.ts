/**
 * Purpose:
 *   Defines border-radius tokens for consistent component geometry.
 *
 * Architecture:
 *   Design-system token layer.
 *
 * Notes:
 *   Aligns with existing moderate rounding in current UI.
 */
export const radius = {
  none: 0,
  sm: 4,
  md: 6,
  lg: 8,
  xl: 10,
  pill: 999,
} as const;
