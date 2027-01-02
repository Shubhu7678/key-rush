import { Component, type ReactNode } from 'react';
import { RotateCw } from 'lucide-react';
import { dismissBoot } from './boot';
import { noteProblem } from './errorReports';
import { t } from '../lib/i18n';

/** Shown in place of a blank screen when a page breaks. Uses plain links, because the app's own menu may be what broke. */
export default class ErrorCatcher extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };

  static getDerivedStateFromError() { return { broken: true }; }

  componentDidCatch(error: unknown) {
    // It may have broken while the opening animation still covered the page.
    dismissBoot();
    noteProblem(error, true);
  }

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main className="ec" role="alert">
        <h1>{t('Something went wrong')}</h1>
        <p>{t('This page stopped working. It’s our mistake, not yours, and your saved results are safe.')}</p>
        <div>
          <button type="button" className="primary-button" onClick={() => window.location.reload()}><RotateCw size={16} aria-hidden="true" /> {t('Reload the page')}</button>
          {window.location.pathname !== '/' && <a href="/">{t('Go to the speed test')}</a>}
        </div>
      </main>
    );
  }
}
