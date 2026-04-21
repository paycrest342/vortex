/**
 * ThemeProvider.tsx
 * Thin wrapper around next-themes.
 * The ACTUAL theme is applied zero-flicker via the <script> in index.html.
 * This keeps React's theme state in sync with localStorage + system preference.
 */
import { ThemeProvider as NextThemesProvider } from 'next-themes';
import type { ReactNode } from 'react';

export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      storageKey="theme"
      disableTransitionOnChange={false}
    >
      {children}
    </NextThemesProvider>
  );
}
