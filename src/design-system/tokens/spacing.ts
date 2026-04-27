/**
 * Purpose:
 *   Defines spacing scale tokens for consistent layout rhythm.
 *
 * Architecture:
 *   Design-system token layer.
 *
 * Notes:
 *   Values are intentionally compact to match current dense enterprise UI.
 */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export type SpacingToken = keyof typeof spacing;
