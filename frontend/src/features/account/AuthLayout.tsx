import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import Logo from '../../components/Logo';
import { t } from '../../lib/i18n';

interface AuthLayoutProps {
  /** What the dark panel beside the form shows. */
  art: ReactNode;
  back: { to: string; label: string };
  /** Sits across from the way back. */
  tools?: ReactNode;
  children: ReactNode;
}

/** The frame around signing in, signing up and choosing a new password. */
export default function AuthLayout({ art, back, tools, children }: AuthLayoutProps) {
  return (
    <div className="auth-layout">
      <aside className="auth-art">
        <div className="auth-art-top">
          <Link className="brand brand-light" to="/" aria-label={t('KeyRush home')}>
            <span className="brand-mark"><Logo size={40} /></span>
            <span>{t('KeyRush')}<span className="brand-period">.</span></span>
          </Link>
        </div>
        <div className="auth-art-copy">{art}</div>
      </aside>
      <main className="auth-main">
        <div className="auth-main-top">
          <Link className="auth-back" to={back.to}><ArrowLeft size={16} /> {back.label}</Link>
          {tools}
        </div>
        <div className="auth-form-wrap">
          <div className="auth-mark" aria-hidden="true"><Logo size={40} /></div>
          {children}
        </div>
      </main>
    </div>
  );
}
