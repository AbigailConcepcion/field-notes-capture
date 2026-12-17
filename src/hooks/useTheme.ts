import { useCallback, useEffect, useState } from 'react';
import { useMediaQuery } from './useMediaQuery';

export type Theme = 'light' | 'dark';

const THEME_KEY = 'fieldnotes:theme';
const THEME_COLORS: Record<Theme, string> = { light: '#14221d', dark: '#0c1310' };

function readStoredTheme(): Theme | null {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

/** Follows the OS setting until the user picks a theme explicitly. */
export function useTheme() {
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)');
  const [stored, setStored] = useState<Theme | null>(readStoredTheme);
  const theme: Theme = stored ?? (prefersDark ? 'dark' : 'light');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', THEME_COLORS[theme]);
  }, [theme]);

  const toggle = useCallback(() => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    setStored(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Non-critical.
    }
  }, [theme]);

  return { theme, toggle };
}
