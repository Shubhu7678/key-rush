import { Moon, Sun } from 'lucide-react';
import type { Theme } from '../hooks/useTheme';
import { t } from '../lib/i18n';

export default function ThemeButton({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  return (
    <button className="icon-button theme-switch" onClick={onToggle} aria-label={t('Switch to {0} mode', theme === 'light' ? t('dark') : t('light'))} title={t('Change appearance')}>
      {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
    </button>
  );
}
