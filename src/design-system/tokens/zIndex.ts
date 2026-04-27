/**
 * Purpose:
 *   Defines z-index stacking tokens for predictable layering.
 *
 * Architecture:
 *   Design-system token layer.
 *
 * Notes:
 *   Centralizing stack levels avoids local hardcoded z-index conflicts.
 */
export const zIndex = {
  base: 0,
  sticky: 100,
  dropdown: 200,
  overlay: 300,
  modal: 400,
  toast: 500,
  tooltip: 600,
} as const;
