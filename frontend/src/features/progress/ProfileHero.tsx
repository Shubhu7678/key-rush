import { useState } from 'react';
import { Check, ChevronDown, Copy, Globe2, Pencil } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Account, UserStats } from '../../api';
import { countries, countryFlag, countryName } from '../../lib/countries';
import { formatClock, formatDuration, initial, plural } from '../../lib/format';
import { levelInfo } from '../../lib/progress';
import { LOCALE, t, tx } from '../../lib/i18n';

function PublicLink({ username, onUsernameChange }: { username: string | null | undefined; onUsernameChange: (username: string) => Promise<string | null> }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(username ?? '');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  if (!username) return null;
  const url = `${window.location.origin}/u/${username}`;
  if (editing) {
    return (
      <form className="pg-handle-edit" onSubmit={async (event) => {
        event.preventDefault();
        const message = await onUsernameChange(draft.trim().toLowerCase());
        if (message) setError(message); else { setEditing(false); setError(''); }
      }}>
        <span>/u/</span>
        <input value={draft} onChange={(event) => setDraft(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} maxLength={20} aria-label={t('Username')} autoFocus />
        <button className="primary-button compact-button" type="submit">{t('Save')}</button>
        <button className="secondary-button compact-button" type="button" onClick={() => { setEditing(false); setDraft(username); setError(''); }}>{t('Cancel')}</button>
        {error && <small role="alert">{error}</small>}
      </form>
    );
  }
  return (
    <div className="pg-handle">
      <Link to={`/u/${username}`}>/u/{username}</Link>
      <button type="button" onClick={() => { navigator.clipboard.writeText(url).catch(() => undefined); setCopied(true); window.setTimeout(() => setCopied(false), 1500); }} aria-label={t('Copy profile link')}>{copied ? <Check size={13} /> : <Copy size={13} />}</button>
      <button type="button" onClick={() => setEditing(true)} aria-label={t('Change username')}><Pencil size={13} /></button>
    </div>
  );
}

export default function ProfileHero({ user, stats, onCountryChange, onUsernameChange }: { user: Account; stats: UserStats | null; onCountryChange: (country: string) => void; onUsernameChange: (username: string) => Promise<string | null> }) {
  const xp = stats?.totalXp ?? 0;
  const { level, title, intoLevel, levelXp, fraction, toNext } = levelInfo(xp);
  const joined = user.joinedAt ? new Date(user.joinedAt).toLocaleDateString(LOCALE, { month: 'short', year: 'numeric' }) : null;
  const seconds = stats?.totalDurationSeconds ?? 0;
  const races = stats?.raceStats?.races ?? 0;
  const wins = stats?.raceStats?.wins ?? 0;
  const totals = [
    { label: t('Tests'), value: (stats?.gamesPlayed ?? 0).toLocaleString() },
    { label: t('Time typing'), value: formatDuration(seconds), hint: formatClock(seconds) },
    { label: t('Avg speed'), value: (stats?.averageWpm ?? 0).toFixed(1), unit: 'wpm' },
    // Wins are out of online races, not out of every test, so the count of races goes next to them.
    races
      ? { label: t('Race wins'), value: wins.toLocaleString(), unit: t('of {0}', plural(races, 'race')) }
      : { label: t('Race wins'), value: '–', unit: t('no races yet') },
  ];
  return (
    <section className="ph" aria-label={t('Your profile')}>
      <div className="ph-id">
        <span className="ph-avatar-wrap">
          <span className="pg-avatar ph-avatar" aria-hidden="true">{initial(user.name)}</span>
          <span className="ph-avatar-level" aria-hidden="true">{t('Lv {0}', level)}</span>
        </span>
        <div className="ph-who">
          <h1>{user.name}</h1>
          <div className="ph-meta">
            <span className="ph-chip ph-chip-handle"><PublicLink username={user.username} onUsernameChange={onUsernameChange} /></span>
            {/* The country shows as text with its flag; an invisible native picker sits on top, so the chip is only as wide as the name. */}
            <label className="ph-chip ph-country" title={t('Change country')}>
              <span className="visually-hidden">{t('Country')}</span>
              {user.country ? <span aria-hidden="true">{countryFlag(user.country)}</span> : <Globe2 size={13} aria-hidden="true" />}
              <span aria-hidden="true">{user.country ? countryName(user.country) : t('Add your country')}</span>
              <ChevronDown size={12} aria-hidden="true" />
              <select value={user.country ?? ''} onChange={(event) => event.target.value && onCountryChange(event.target.value)}>
                {!user.country && <option value="">{t('Add your country')}</option>}
                {countries.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
              </select>
            </label>
            {joined && <span className="ph-joined">{t('Since {0}', joined)}</span>}
          </div>
          <div className="ph-level" role="progressbar" aria-label={t('Level {0}, {1} XP to level {2}', level, toNext, level + 1)} aria-valuemin={0} aria-valuemax={levelXp} aria-valuenow={intoLevel}>
            <strong>{title}</strong>
            <span className="ph-bar"><i style={{ width: `${Math.max(2, fraction * 100)}%` }} /></span>
            <small>{tx('{0} XP to level {1}', <b>{toNext}</b>, level + 1)}</small>
          </div>
        </div>
      </div>
      <dl className="ph-stats">
        {totals.map(({ label, value, unit, hint }) => (
          <div key={label} title={hint}>
            <dt>{label}</dt>
            <dd>{value}{unit && <small>{unit}</small>}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
