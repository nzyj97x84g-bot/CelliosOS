/**
 * Purpose:
 *   Defines design-system color tokens based on the existing Cellios color world.
 *
 * Architecture:
 *   Design-system token layer. May be used by UI components and themes.
 *
 * Notes:
 *   Colors are mapped to existing CSS variables and current semantic shades to
 *   preserve visual identity during UI refactoring.
 */
export const colors = {
  background: "var(--lp-bg)",
  surface: "var(--lp-card)",
  text: "var(--lp-text)",
  textMuted: "var(--lp-text2)",
  textSubtle: "var(--lp-text3)",
  border: "var(--lp-border)",
  borderStrong: "#D8D5CF",

  accent: "var(--lp-accent)",
  success: "var(--lp-green)",
  warning: "var(--lp-amber)",
  danger: "var(--lp-red)",

  successSoft: "#EAF8EF",
  warningSoft: "#FFF4E6",
  dangerSoft: "#FEECEC",
  tealSoft: "#E6F8F1",
  teal: "#0F766E",
  purpleSoft: "#F1EFFF",
  purple: "#5B21B6",
  copperSoft: "#FDF0EA",
  copper: "#9A3412",
  blueSoft: "#E8F0FF",
  blue: "var(--lp-accent)",
} as const;

export type ColorToken = keyof typeof colors;
