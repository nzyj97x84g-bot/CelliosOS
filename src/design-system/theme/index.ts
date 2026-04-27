/**
 * Purpose:
 *   Exposes theme primitives and provider from a single entrypoint.
 *
 * Architecture:
 *   Design-system theme barrel file.
 *
 * Notes:
 *   Keeps imports stable as theme internals evolve.
 */
export { celliosTheme } from "@/src/design-system/theme/celliosTheme";
export type { CelliosTheme } from "@/src/design-system/theme/celliosTheme";
export { ThemeProvider, useTheme } from "@/src/design-system/theme/ThemeProvider";
