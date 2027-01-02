import { useState } from 'react';
import type { AdminOverview } from '../../api';
import { shortDate } from '../../lib/format';
import { number } from './adminText';
import { t, tx } from '../../lib/i18n';

const METRICS = [
  { id: 'runs', label: t('Runs') },
  { id: 'activeUsers', label: t('Active users') },
  { id: 'signups', label: t('Sign-ups') },
] as const;

/** One series at a time, picked with the switch, so it never needs a second axis. */
export default function TrendChart({ daily }: { daily: AdminOverview['daily'] }) {
  const [metric, setMetric] = useState<(typeof METRICS)[number]['id']>('runs');
  const [active, setActive] = useState<number | null>(null);
  const label = METRICS.find((item) => item.id === metric)!.label;
  // A new site has empty weeks at the start: begin at the first day with anything on it, but show at least two weeks.
  const first = daily.findIndex((day) => day.runs + day.activeUsers + day.signups > 0);
  const days = daily.slice(Math.min(first < 0 ? daily.length : first, daily.length - 14));
  const max = Math.max(2, ...days.map((day) => day[metric]));
  const top = max % 2 ? max + 1 : max;
  const shown = active === null ? null : days[active];
  const step = Math.ceil(days.length / 5);
  return (
    <section className="pg-card ad-trend-card" aria-label={t('{0} over the last {1} days', label, days.length)}>
      <div className="pg-card-head">
        <h2>{tx('Last {0} days {1}', days.length, <small>{shown ? `${shortDate(shown.date)}: ${number(shown[metric])} ${label.toLowerCase()}` : metric === 'activeUsers' ? t('players per day') : `${number(days.reduce((total, day) => total + day[metric], 0))} ${label.toLowerCase()}`}</small>)}</h2>
        <div className="ad-tabs" role="group" aria-label={t('Chart metric')}>
          {METRICS.map((item) => <button type="button" key={item.id} aria-pressed={metric === item.id} onClick={() => setMetric(item.id)}>{item.label}</button>)}
        </div>
      </div>
      <div className="ad-chart">
        <div className="ad-chart-y" aria-hidden="true"><span>{number(top)}</span><span>{number(top / 2)}</span><span>0</span></div>
        <div className="ad-chart-plot" onMouseLeave={() => setActive(null)}>
          {days.map((day, index) => (
            <button key={day.date} type="button" className="ad-column" aria-label={`${shortDate(day.date)}: ${day[metric]} ${label.toLowerCase()}`} onMouseEnter={() => setActive(index)} onFocus={() => setActive(index)} onBlur={() => setActive(null)}>
              <span style={{ height: `${day[metric] / top * 100}%` }} />
              {/* labels count back from today, so the last one always is today */}
              {(days.length - 1 - index) % step === 0 && <small aria-hidden="true">{index === days.length - 1 ? t('Today') : shortDate(day.date)}</small>}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
