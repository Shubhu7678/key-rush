import { useState } from 'react';
import { Check } from 'lucide-react';
import { solveProblem, type Problem } from '../../api';
import { timeAgo } from './visits';
import { t, tx } from '../../lib/i18n';

/** What broke in the last 30 days, the latest first. */
export default function AdminProblems({ problems, token, onSolved }: { problems: Problem[] | null; token: string; onSolved: (id: string) => void }) {
  const [failed, setFailed] = useState('');
  const solve = (id: string) => {
    setFailed('');
    solveProblem(token, id).then(() => onSolved(id)).catch(() => setFailed(t('Could not remove it. Try again.')));
  };
  if (!problems) return <p className="pb-none">{t('Loading…')}</p>;
  return (
    <section className="pg-card" aria-label={t('Problems')}>
      <div className="pg-card-head"><h2>{tx('Problems {0}', <small>{t('last 30 days')}</small>)}</h2></div>
      {failed && <p className="arena-error" role="alert">{failed}</p>}
      {problems.length === 0 && <p className="pb-none">{t('Nothing has broken. New problems show up here by themselves.')}</p>}
      <ul className="pb-list">
        {problems.map((item) => (
          <li key={item.id}>
            <div>
              <strong>{item.message}</strong>
              <p>
                {item.source === 'server' ? t('On the server') : <>{tx('In the app, on {0}', <b>{item.place || '/'}</b>)}</>}
                {item.crashed && t(', the page crashed')}
                {(item.browser || item.device) && `, ${[item.browser, item.device].filter(Boolean).join(' on ')}`}
              </p>
              {item.stack && <details><summary>{t('Details for fixing it')}</summary><pre>{item.stack}</pre></details>}
            </div>
            <span><b>{item.count === 1 ? t('Once') : t('{0} times', item.count.toLocaleString())}</b>{timeAgo(item.lastAt)}</span>
            <button type="button" className="secondary-button compact-button" onClick={() => solve(item.id)}><Check size={14} aria-hidden="true" /> {t('Solved')}</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
