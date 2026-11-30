import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ReactNode } from "react";
import { BRAND_STORAGE_THEME } from "@/lib/brandConfig";
import { isRedesignEnabled } from "@/redesign/flag";

/** The new design has no dark colours (owner decision): pinned to light. The saved choice stays for the old site. */
const FORCED_THEME = isRedesignEnabled() ? "light" : undefined;

export const ThemeProvider = ({ children }: { children: ReactNode }) => (
  <NextThemesProvider
    attribute="class"
    defaultTheme="system"
    enableSystem
    forcedTheme={FORCED_THEME}
    disableTransitionOnChange={false}
    storageKey={BRAND_STORAGE_THEME}
  >
    {children}
  </NextThemesProvider>
);
