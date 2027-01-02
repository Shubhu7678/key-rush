import { Link } from 'react-router-dom';
import type { ModeRecord } from '../../lib/keyStats';
import type { TryTest } from './Rankings';

function BestCell({ record, unit }: { record: ModeRecord; unit: string }) {
  const average = record.bestAccuracy === null;
  const accuracy = `${Math.round(record.bestAccuracy ?? record.averageAccuracy)}%`;
  return (
    <div className="pg-best" tabIndex={0}>
      <span>{record.target} {unit}</span>
      <strong>{Math.round(record.bestWpm)}</strong>
      <small>{accuracy}{average && ' avg'}</small>
      {/* The whole run at a glance. Older bests were saved without raw speed and consistency. */}
      <div className="pg-best-detail" aria-hidden="true">
        <small>{record.target} {unit}</small>
        <span>{Math.round(record.bestWpm)} wpm</span>
        {record.bestRaw !== undefined && <span>{Math.round(record.bestRaw)} raw</span>}
        <span>{accuracy} {average ? 'avg acc' : 'acc'}</span>
        {record.bestConsistency !== undefined && <span>{Math.round(record.bestConsistency)}% con</span>}
        {record.bestAt && <small>{new Date(record.bestAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</small>}
      </div>
    </div>
  );
}

export default function PersonalBests({ time, words, onTry }: { time: ModeRecord[]; words: ModeRecord[]; onTry?: TryTest }) {
  const all = [...time.map((record) => ({ record, mode: 'time' as const, unit: 'seconds' })), ...words.map((record) => ({ record, mode: 'words' as const, unit: 'words' }))];
  const tried = all.filter(({ record }) => record.runs > 0);
  const untried = onTry ? all.filter(({ record }) => !record.runs) : [];
  if (!tried.length && !untried.length) return null;
  return (
    <section className="pg-card pg-bests" aria-labelledby="pg-bests-title">
      <div className="pg-card-head"><h2 id="pg-bests-title">Personal bests</h2></div>
      {tried.length > 0 && <div className="pg-bests-row">{tried.map(({ record, unit }) => <BestCell record={record} unit={unit} key={`${unit}-${record.target}`} />)}</div>}
      {untried.length > 0 && <p className="pg-untried"><span>Not tried yet</span>{untried.map(({ record, mode, unit }) => <Link to="/" key={`${unit}-${record.target}`} onClick={() => onTry?.(mode, record.target)}>{record.target} {unit}</Link>)}</p>}
    </section>
  );
}
