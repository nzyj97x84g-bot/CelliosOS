/**
 * Purpose:
 *   Provides a lightweight React context for design-system theme access.
 *
 * Architecture:
 *   Design-system theme layer for client-side UI composition.
 *
 * Notes:
 *   This provider does not alter existing app styling yet; it prepares phased
 *   migration to token-driven components.
 */
"use client";

import { createContext, useContext, type ReactNode } from "react";
import { celliosTheme, type CelliosTheme } from "@/src/design-system/theme/celliosTheme";

const ThemeContext = createContext<CelliosTheme>(celliosTheme);

type ThemeProviderProps = {
  children: ReactNode;
  value?: CelliosTheme;
};

export function ThemeProvider({ children, value }: ThemeProviderProps) {
  return <ThemeContext.Provider value={value || celliosTheme}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
