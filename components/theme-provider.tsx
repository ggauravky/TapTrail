"use client";

import { ThemeProvider as NextThemes, useTheme } from "next-themes";
import { useEffect } from "react";

const barColors = { light: "#f2f5f3", dark: "#101412" };

/** Phones colour their address bar from this tag, which only knows the system setting. */
function BarColor() {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    const color = barColors[resolvedTheme === "dark" ? "dark" : "light"];
    for (const tag of document.querySelectorAll('meta[name="theme-color"]')) {
      tag.setAttribute("content", color);
    }
  }, [resolvedTheme]);
  return null;
}

/**
 * Follows the system until a theme is chosen; the choice is kept in the browser.
 * Without disableTransitionOnChange: it also restyles the whole page twice on every
 * load, which held up early taps on slow phones. ThemeSwitch does it on a real change.
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemes attribute="class" defaultTheme="system" enableSystem>
      <BarColor />
      {children}
    </NextThemes>
  );
}
