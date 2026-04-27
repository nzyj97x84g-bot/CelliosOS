/**
 * Purpose:
 *   Defines responsive breakpoints for shared layout behavior.
 *
 * Architecture:
 *   Design-system token layer.
 *
 * Notes:
 *   Desktop-first defaults with practical breakpoints for tablet/mobile fallback.
 */
export const breakpoints = {
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
  xxl: 1536,
} as const;
