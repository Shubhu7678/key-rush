import { useCallback, useState } from 'react';
import { Share2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Account } from '../../api';
import { ShareDialog } from '../../app/pages';
import type { ModeRecord } from '../../lib/keyStats';
import type { TryTest } from './Rankings';
import { LOCALE, t } from '../../lib/i18n';

/** Only these lengths have a leaderboard. */
const RANKED_SECONDS = [15, 30, 60];

function BestCell({ record, unit, onShare }: { record: ModeRecord; unit: string; onShare?: () => void }) {
  const average = record.bestAccuracy === null;
  const accuracy = `${Math.round(record.bestAccuracy ?? record.averageAccuracy)}%`;
  const content = (
    <>
      <span>{record.target} {unit}</span>
      <strong>{Math.round(record.bestWpm)}</strong>
      <small>{accuracy}{average && ` ${t('avg')}`}</small>
      {/* The whole run at a glance. Older bests were saved without raw speed and consistency. */}
      <span className="pg-best-detail" aria-hidden="true">
        <small>{record.target} {unit}</small>
        <span>{t('{0} wpm', Math.round(record.bestWpm))}</span>
        {record.bestRaw !== undefined && <span>{t('{0} raw', Math.round(record.bestRaw))}</span>}
        <span>{accuracy} {average ? t('avg acc') : t('acc')}</span>
        {record.bestConsistency !== undefined && <span>{t('{0}% con', Math.round(record.bestConsistency))}</span>}
        {record.bestAt && <small>{new Date(record.bestAt).toLocaleDateString(LOCALE ?? 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</small>}
      </span>
    </>
  );
  return onShare
    ? <button type="button" className="pg-best" onClick={onShare} aria-label={t('Share your {0} {1} best, {2} WPM', record.target, unit, Math.round(record.bestWpm))}>{content}</button>
    : <div className="pg-best" tabIndex={0}>{content}</div>;
}

export default function PersonalBests({ time, words, hindi = false, onTry, owner = null, token }: {
  time: ModeRecord[];
  words: ModeRecord[];
  /** Records in Hindi, which no leaderboard ranks. */
  hindi?: boolean;
  onTry?: TryTest;
  /** The player, when these are their own records to share. */
  owner?: Account | null;
  token: string;
}) {
  const all = [...time.map((record) => ({ record, mode: 'time' as const, unit: t('seconds') })), ...words.map((record) => ({ record, mode: 'words' as const, unit: t('words') }))];
  const tried = all.filter(({ record }) => record.runs > 0);
  const [shared, setShared] = useState<(typeof all)[number] | null>(null);
  const stopSharing = useCallback(() => setShared(null), []);
  const fastest = tried.length ? tried.reduce((best, item) => (item.record.bestWpm > best.record.bestWpm ? item : best)) : null;
  const untried = onTry ? all.filter(({ record }) => !record.runs) : [];
  const titleId = hindi ? 'pg-hindi-bests-title' : 'pg-bests-title';
  if (!tried.length && !untried.length) return null;
  return (
    <section className="pg-card pg-bests" aria-labelledby={titleId}>
      <div className="pg-card-head"><h2 id={titleId}>{hindi ? t('Hindi personal bests') : t('Personal bests')}</h2>
        {owner && fastest && <button type="button" className="secondary-button compact-button" onClick={() => setShared(fastest)}><Share2 size={14} /> {t('Share')}</button>}
      </div>
      {tried.length > 0 && <div className="pg-bests-row">{tried.map((item) => <BestCell record={item.record} unit={item.unit} onShare={owner ? () => setShared(item) : undefined} key={`${item.unit}-${item.record.target}`} />)}</div>}
      {untried.length > 0 && <p className="pg-untried"><span>{t('Not tried yet')}</span>{untried.map(({ record, mode, unit }) => <Link to="/" key={`${unit}-${record.target}`} onClick={() => onTry?.(mode, record.target)}>{record.target} {unit}</Link>)}</p>}
      {owner && shared && (
        <ShareDialog
          name={owner.name}
          country={owner.country ?? null}
          wpm={shared.record.bestWpm}
          accuracy={shared.record.bestAccuracy}
          label={`${shared.record.target} ${shared.mode === 'time' ? t('second') : t('word')} ${hindi ? t('Hindi test') : t('test')}`}
          token={token}
          rankedSeconds={!hindi && shared.mode === 'time' && RANKED_SECONDS.includes(shared.record.target) ? shared.record.target : undefined}
          savedRecord
          hindi={hindi}
          createLink={async () => (owner.username ? `${window.location.origin}/u/${owner.username}` : window.location.origin)}
          onClose={stopSharing}
        />
      )}
    </section>
  );
}
