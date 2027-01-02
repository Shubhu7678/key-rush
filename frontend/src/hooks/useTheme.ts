import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';
const KEY = 'keyrush-theme-v2';

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'));
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(KEY, theme);
  }, [theme]);
  const toggleTheme = () => setTheme((current) => (current === 'light' ? 'dark' : 'light'));
  return { theme, toggleTheme };
}
