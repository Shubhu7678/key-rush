import { number } from './adminText';
import { t } from '../../lib/i18n';

export default function Bars({ title, note, rows }: { title: string; note?: string; rows: Array<{ label: string; value: number; detail?: string }> }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  return (
    <section className="pg-card" aria-label={title}>
      <div className="pg-card-head"><h2>{title}</h2>{note && <span>{note}</span>}</div>
      {rows.length === 0 ? <p className="pg-muted">{t('No data yet.')}</p> : (
        <ul className="ad-bars">
          {rows.map((row) => (
            <li key={row.label}>
              <span className="ad-bar-label">{row.label}</span>
              <span className="pg-bar"><span style={{ width: `${row.value / max * 100}%` }} /></span>
              <span className="ad-bar-value"><strong>{number(row.value)}</strong>{row.detail && <small>{row.detail}</small>}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
