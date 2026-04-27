/**
 * Purpose:
 *   Defines typography tokens for font sizing and line-height consistency.
 *
 * Architecture:
 *   Design-system token layer.
 *
 * Notes:
 *   Reflects current compact dashboard-focused UI density.
 */
export const typography = {
  fontFamily: "Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
  size: {
    xs: 10,
    sm: 11,
    md: 12,
    lg: 13,
    xl: 16,
    xxl: 18,
  },
  lineHeight: {
    tight: 1.2,
    normal: 1.4,
    relaxed: 1.6,
  },
  weight: {
    regular: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
  },
} as const;
