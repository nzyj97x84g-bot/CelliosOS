/**
 * Purpose:
 *   Composes Cellios design-system theme from token definitions.
 *
 * Architecture:
 *   Design-system theme layer consumed by UI providers/components.
 *
 * Notes:
 *   Keeps current color world and spacing/typography scales centralized.
 */
import { breakpoints } from "@/src/design-system/tokens/breakpoints";
import { colors } from "@/src/design-system/tokens/colors";
import { radius } from "@/src/design-system/tokens/radius";
import { shadows } from "@/src/design-system/tokens/shadows";
import { spacing } from "@/src/design-system/tokens/spacing";
import { typography } from "@/src/design-system/tokens/typography";
import { zIndex } from "@/src/design-system/tokens/zIndex";

export const celliosTheme = {
  colors,
  spacing,
  typography,
  radius,
  shadows,
  zIndex,
  breakpoints,
} as const;

export type CelliosTheme = typeof celliosTheme;
