import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useEffect } from 'react';
import { ArrowRight, Check, ChevronDown, Copy, Crown, Pencil, Gauge, Globe2, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react';
import { getRankings, knownRankings, type Account, type RankPlace, type SavedSession, type TestRanking, type UserStats } from './api';
import { countries, countryFlag, countryName } from './countries';
import type { ModeRecord } from './keyStats';
import { AchievementGlyph } from './AchievementIcons';
import { ordinal } from './RaceRecord';
import { PageSkeleton } from './Loading';
import { useSeen } from './motion';
import { buildAchievements, levelInfo, nextSpeedMilestone } from './progress';

export function formatClock(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor(totalSeconds % 3600 / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
}

/** Time spent typing in words people read at a glance: "2h 10m", "14m", "45s". */
export function formatDuration(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor(totalSeconds % 3600 / 60);
  if (hours) return `${hours}h ${minutes}m`;
  if (minutes) return `${minutes}m`;
  return `${Math.round(totalSeconds)}s`;
}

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
        <input value={draft} onChange={(event) => setDraft(event.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} maxLength={20} aria-label="Username" autoFocus />
        <button className="primary-button compact-button" type="submit">Save</button>
        <button className="secondary-button compact-button" type="button" onClick={() => { setEditing(false); setDraft(username); setError(''); }}>Cancel</button>
        {error && <small role="alert">{error}</small>}
      </form>
    );
  }
  return (
    <div className="pg-handle">
      <Link to={`/u/${username}`}>/u/{username}</Link>
      <button type="button" onClick={() => { navigator.clipboard.writeText(url).catch(() => undefined); setCopied(true); window.setTimeout(() => setCopied(false), 1500); }} aria-label="Copy profile link">{copied ? <Check size={13} /> : <Copy size={13} />}</button>
      <button type="button" onClick={() => setEditing(true)} aria-label="Change username"><Pencil size={13} /></button>
    </div>
  );
}

export function ProfileHero({ user, stats, onCountryChange, onUsernameChange }: { user: Account; stats: UserStats | null; onCountryChange: (country: string) => void; onUsernameChange: (username: string) => Promise<string | null> }) {
  const xp = stats?.totalXp ?? 0;
  const { level, title, intoLevel, levelXp, fraction, toNext } = levelInfo(xp);
  const joined = user.joinedAt ? new Date(user.joinedAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : null;
  const seconds = stats?.totalDurationSeconds ?? 0;
  const races = stats?.raceStats?.races ?? 0;
  const wins = stats?.raceStats?.wins ?? 0;
  const totals = [
    { label: 'Tests', value: (stats?.gamesPlayed ?? 0).toLocaleString() },
    { label: 'Time typing', value: formatDuration(seconds), hint: formatClock(seconds) },
    { label: 'Avg speed', value: (stats?.averageWpm ?? 0).toFixed(1), unit: 'wpm' },
    // Wins are out of online races, not out of every test, so the count of races goes next to them.
    races
      ? { label: 'Race wins', value: wins.toLocaleString(), unit: `of ${races.toLocaleString()} ${races === 1 ? 'race' : 'races'}` }
      : { label: 'Race wins', value: '–', unit: 'no races yet' },
  ];
  return (
    <section className="ph" aria-label="Your profile">
      <div className="ph-id">
        <span className="ph-avatar-wrap">
          <span className="pg-avatar ph-avatar" aria-hidden="true">{user.name.trim().charAt(0).toUpperCase()}</span>
          <span className="ph-avatar-level" aria-hidden="true">Lv {level}</span>
        </span>
        <div className="ph-who">
          <h1>{user.name}</h1>
          <div className="ph-meta">
            <span className="ph-chip ph-chip-handle"><PublicLink username={user.username} onUsernameChange={onUsernameChange} /></span>
            {/* The country shows as text with its flag; an invisible native picker sits on top, so the chip is only as wide as the name. */}
            <label className="ph-chip ph-country" title="Change country">
              <span className="visually-hidden">Country</span>
              {user.country ? <span aria-hidden="true">{countryFlag(user.country)}</span> : <Globe2 size={13} aria-hidden="true" />}
              <span aria-hidden="true">{user.country ? countryName(user.country) : 'Add your country'}</span>
              <ChevronDown size={12} aria-hidden="true" />
              <select value={user.country ?? ''} onChange={(event) => event.target.value && onCountryChange(event.target.value)}>
                {!user.country && <option value="">Add your country</option>}
                {countries.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
              </select>
            </label>
            {joined && <span className="ph-joined">Since {joined}</span>}
          </div>
          <div className="ph-level" role="progressbar" aria-label={`Level ${level}, ${toNext} XP to level ${level + 1}`} aria-valuemin={0} aria-valuemax={levelXp} aria-valuenow={intoLevel}>
            <strong>{title}</strong>
            <span className="ph-bar"><i style={{ width: `${Math.max(2, fraction * 100)}%` }} /></span>
            <small><b>{toNext}</b> XP to level {level + 1}</small>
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

function topShare(place: RankPlace) {
  const share = place.rank / place.total * 100;
  return `Top ${share < 10 ? share.toFixed(2).replace(/\.?0+$/, '') : Math.round(share)}%`;
}

function gapTo(place: RankPlace | null, best: number) {
  if (!place || place.rank === 1 || place.nextWpm === null) return null;
  return Math.max(1, Math.floor(place.nextWpm - best) + 1);
}

function RankStat({ label, place }: { label: ReactNode; place: RankPlace | null }) {
  const top = place?.rank === 1 && place.total > 1;
  return (
    <span className="rk-place" role="cell">
      <span className="rk-label">{label}</span>
      <span className="rk-rank">
        {top && <Crown size={13} aria-hidden="true" />}
        <strong>{place ? ordinal(place.rank) : '–'}</strong>
        {/* A board with only a few players says nothing flattering or useful about its size. */}
        {!place ? <small>set country</small> : place.total >= 10 && <small>{topShare(place)} of {place.total.toLocaleString()}</small>}
      </span>
    </span>
  );
}

/** Sets the speed test up for one kind of test, just before going there. */
export type TryTest = (mode: 'time' | 'words', target: number) => void;

const DEFEND = 'You’re number one. Defend it!';

function rankHint(test: TestRanking, countryLabel: string | null) {
  if (!test.world || test.best === null) return '';
  // Being first on a board with nobody else on it isn't a win yet, so say what would make it one.
  if (test.world.total === 1) return 'First on this board. Invite a friend to take you on.';
  const worldGap = gapTo(test.world, test.best);
  if (worldGap !== null) return `+${worldGap} WPM to pass the next typist`;
  const countryGap = gapTo(test.country, test.best);
  if (countryLabel && countryGap !== null) return `World #1. +${countryGap} WPM to climb in ${countryLabel}`;
  return DEFEND;
}

/** True when the player holds first place on every board, so the page can say it once. */
export function topOfEveryBoard(tests: TestRanking[]) {
  return tests.length > 0 && tests.every((test) => rankHint(test, null) === DEFEND && (!test.country || test.country.rank === 1));
}

/** One line per timed test. `onTry` adds the Play links that only make sense on your own page. */
export function RankCards({ tests: all, country, onTry }: { tests: TestRanking[]; country: string | null; onTry?: TryTest }) {
  const countryLabel = country ? countryName(country) : null;
  const own = Boolean(onTry);
  // Boards without a run yet are left out: "Not tried yet" further down names them.
  const tests = all.filter((test) => test.best !== null);
  if (!tests.length) return own ? <p className="pg-muted">Finish a 15, 30 or 60 second test to get on the board. <Link to="/" className="lobby-record-link" onClick={() => onTry?.('time', 30)}>Take a 30 second test <ArrowRight size={14} /></Link></p> : null;
  return (
    <div className="rk" role="table" aria-label="Leaderboard ranks">
      {tests.map((test) => {
        const hint = rankHint(test, countryLabel);
        return (
          <div className="rk-tile" role="row" key={test.seconds}>
            <span className="rk-top">
              <span className="rk-test" role="cell">{test.seconds}s test</span>
              {own && <span role="cell"><Link to="/" className="rk-play" onClick={() => onTry?.('time', test.seconds)} aria-label={`Play a ${test.seconds} second test`}>Play <ArrowRight size={13} /></Link></span>}
            </span>
            <span className="rk-best" role="cell"><strong>{Math.round(test.best ?? 0)}</strong> wpm</span>
            <span className="rk-places">
              <RankStat label="World" place={test.world} />
              <RankStat label={countryLabel ?? 'Country'} place={test.country} />
            </span>
            {own && hint && hint !== DEFEND && <span className="rk-hint" role="cell">{hint}</span>}
          </div>
        );
      })}
    </div>
  );
}

export function Rankings({ token, country, refreshKey, onTry }: { token: string; country: string | null; refreshKey: number; onTry: TryTest }) {
  const [tests, setTests] = useState(() => knownRankings(token));
  useEffect(() => {
    let cancelled = false;
    const stop = new AbortController();
    getRankings(token, stop.signal).then((result) => { if (!cancelled) setTests(result.tests); }).catch(() => { if (!cancelled) setTests([]); });
    return () => { cancelled = true; stop.abort(); };
  }, [token, country, refreshKey]);
  return (
    <section className="pg-card pg-ranks" aria-labelledby="pg-ranks-title">
      <div className="pg-card-head">
        <h2 id="pg-ranks-title">All-time leaderboards{tests && topOfEveryBoard(tests) && <span className="rk-crowned"><Crown size={13} aria-hidden="true" />#1 on every board</span>}</h2>
        <Link to="/leaderboard" className="lobby-record-link">Full leaderboard <ArrowRight size={14} /></Link>
      </div>
      {tests === null ? <PageSkeleton shape="rows" label="Loading your rankings" /> : <RankCards tests={tests} country={country} onTry={onTry} />}
    </section>
  );
}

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

export function PersonalBests({ time, words, onTry }: { time: ModeRecord[]; words: ModeRecord[]; onTry?: TryTest }) {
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

function GoalCard({ icon: Icon, title, value, target, note, action, to, done }: {
  icon: LucideIcon; title: string; value: number; target: number; note: string; action: string; to: string; done?: boolean;
}) {
  const ring = 2 * Math.PI * 24;
  const share = Math.min(1, target ? value / target : 0);
  return (
    <Link to={to} className={`gl ${done ? 'gl-done' : ''}`}>
      <span className="gl-ring" role="img" aria-label={`${Math.round(share * 100)}% of the way`}>
        <svg viewBox="0 0 56 56" aria-hidden="true">
          <circle cx="28" cy="28" r="24" className="gl-track" />
          <circle cx="28" cy="28" r="24" className="gl-fill" strokeDasharray={ring} strokeDashoffset={ring * (1 - share)} />
        </svg>
        {done ? <Check size={22} strokeWidth={3} aria-hidden="true" /> : <Icon size={20} aria-hidden="true" />}
      </span>
      <span className="gl-copy">
        <strong>{title}</strong>
        <span>{note}</span>
      </span>
      <span className="gl-action">{action} <ArrowRight size={13} /></span>
    </Link>
  );
}

export function SpeedGoal({ stats }: { stats: UserStats | null }) {
  const best = Math.round(stats?.bestWpm ?? 0);
  const target = nextSpeedMilestone(best);
  return <GoalCard icon={Gauge} title={`Reach ${target} WPM`} value={best} target={target} note={best ? `${target - best} to go · best ${best}` : 'Set your first speed record'} action="Speed test" to="/" />;
}

const SPEED_MODES = new Set(['time', 'words', 'quote', 'race', 'daily']);

// A run this slow is someone who walked away from the test, not their typing speed.
const ABANDONED_WPM = 10;
const average = (values: number[]) => values.reduce((total, value) => total + value, 0) / values.length;

export function SpeedChart({ sessions }: { sessions: SavedSession[] }) {
  const runs = sessions.filter((session) => SPEED_MODES.has(session.mode) && !session.lessonId.startsWith('lesson-') && session.wpm >= ABANDONED_WPM).slice(0, 20).reverse();
  const [hover, setHover] = useState<number | null>(null);
  if (runs.length < 2) {
    return (
      <div className="pg-chart-empty">
        <svg viewBox="0 0 300 80" aria-hidden="true"><path d="M0 70 C40 66 60 58 90 54 S150 40 180 34 S250 18 300 10" /></svg>
        <strong>Your speed chart starts here</strong>
        <span>Finish {2 - runs.length} more speed test or race {runs.length ? 'run' : 'runs'} to see how fast you’re improving.</span>
      </div>
    );
  }
  const speeds = runs.map((run) => run.wpm);
  const span = Math.min(5, Math.floor(runs.length / 2));
  const recent = average(speeds.slice(-Math.max(1, Math.min(5, runs.length))));
  const change = Math.round(average(speeds.slice(-span)) - average(speeds.slice(0, span)));
  const best = Math.max(...speeds);
  // The line doesn't need to start at zero, and starting near the slowest run shows the movement.
  const floor = Math.max(0, Math.floor((Math.min(...speeds) - 10) / 10) * 10);
  const top = Math.ceil((best + 6) / 10) * 10;
  const x = (index: number) => index / (runs.length - 1) * 100;
  const y = (wpm: number) => 100 - (wpm - floor) / (top - floor) * 100;
  const line = speeds.map((wpm, index) => `${index ? 'L' : 'M'}${x(index)} ${y(wpm)}`).join(' ');
  const active = hover === null ? null : runs[hover];

  return (
    <div className="tt tt-body sp">
      <div>
        <p className="tt-now"><strong>{Math.round(recent)}</strong> wpm lately</p>
        <p className="tt-note">Average of your last {Math.max(1, Math.min(5, runs.length))} speed tests and races</p>
        <div className="tt-rows">
          <p><span>Best of these</span><span><b>{Math.round(best)}</b> wpm</span></p>
          {change !== 0 && <p><span>Trend</span><span className={change > 0 ? 'sp-up' : 'sp-down'}>
            {change > 0 ? <TrendingUp size={17} aria-hidden="true" /> : <TrendingDown size={17} aria-hidden="true" />}
            <b>{change > 0 ? '+' : ''}{change}</b> wpm
          </span></p>}
        </div>
      </div>
      <div className="pg-chart">
      <div className="pg-chart-plot"
        onMouseMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          setHover(Math.max(0, Math.min(runs.length - 1, Math.round((event.clientX - box.left) / box.width * (runs.length - 1)))));
        }}
        onMouseLeave={() => setHover(null)}>
        {[top, Math.round((top + floor) / 2), floor].map((value) => (
          <span className="pg-chart-grid" key={value} style={{ top: `${y(value)}%` }}><i>{value}</i></span>
        ))}
        <span className="pg-chart-best sp-avg" style={{ top: `${y(recent)}%` }}><i>Average {Math.round(recent)}</i></span>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`Speed over your last ${runs.length} runs, from ${Math.round(speeds[0])} to ${Math.round(speeds[speeds.length - 1])} WPM`}>
          <path className="pg-chart-area" d={`${line} L100 100 L0 100 Z`} />
          <path className="pg-chart-line" d={line} vectorEffect="non-scaling-stroke" />
        </svg>
        {speeds.map((wpm, index) => (
          <span className={`sp-dot ${wpm === best ? 'sp-dot-best' : ''}`} key={runs[index]._id} style={{ left: `${x(index)}%`, top: `${y(wpm)}%` }} />
        ))}
        {active && hover !== null && (
          <>
            <span className="pg-chart-cross" style={{ left: `${x(hover)}%` }} />
            <span className="pg-chart-dot" style={{ left: `${x(hover)}%`, top: `${y(active.wpm)}%` }} />
            <span className={`pg-chart-tip ${x(hover) > 70 ? 'pg-chart-tip-left' : ''}`} style={{ left: `${x(hover)}%`, top: `${y(active.wpm)}%` }}>
              <strong>{Math.round(active.wpm)} WPM</strong>
              <span>{Math.round(active.accuracy)}% accuracy · {active.mode === 'race' ? 'race' : active.mode === 'daily' ? 'daily challenge' : `${active.mode} test`}</span>
              <span>{new Date(active.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
            </span>
          </>
        )}
      </div>
      <div className="pg-chart-axis"><span>{runs.length} runs ago</span><span>Latest</span></div>
      </div>
    </div>
  );
}

/** Badges that build on each other sit on one line. `goals` are what each badge asks for, in a few words. */
const BADGE_PATHS: Array<{ name: string; to: string; unit?: string; goals: Record<string, string> }> = [
  { name: 'Speed', to: '/', unit: 'wpm', goals: { 'wpm-10': '10 wpm', 'wpm-20': '20 wpm', 'wpm-30': '30 wpm', 'wpm-50': '50 wpm', 'wpm-70': '70 wpm', 'wpm-100': '100 wpm' } },
  { name: 'Practice', to: '/', goals: { 'first-run': 'First run', 'streak-3': '3 days in a row', 'streak-7': '7 days in a row', 'runs-50': '50 runs' } },
  { name: 'Lessons', to: '/learn', goals: { 'lesson-first': 'First lesson', 'lessons-5': '5 lessons', 'lessons-25': 'All 25 lessons' } },
  { name: 'Racing', to: '/game-zone', goals: { 'race-first': 'First online race', 'race-win': 'Win a race' } },
];

export function Achievements({ stats }: { stats: UserStats | null }) {
  const [ref, seen] = useSeen<HTMLElement>();
  const achievements = buildAchievements(stats);
  const unlocked = achievements.filter((item) => item.unlocked).length;
  const wins = stats?.raceStats?.wins ?? 0;
  const runs = stats?.gamesPlayed ?? 0;
  const soFar: Record<string, string> = {
    Speed: stats?.bestWpm ? `Best ${Math.round(stats.bestWpm)} wpm` : 'No runs yet',
    Practice: `${runs.toLocaleString()} ${runs === 1 ? 'run' : 'runs'}`,
    Lessons: `${stats?.lessonsCompleted ?? 0} of 25 done`,
    Racing: `${wins.toLocaleString()} ${wins === 1 ? 'win' : 'wins'}`,
  };
  return (
    <section ref={ref} className={`pg-card ach ${seen ? 'ach-seen' : ''}`} aria-labelledby="pg-badges-title">
      <header className="ach-head">
        <div>
          <h2 id="pg-badges-title">Achievements</h2>
          <p>{unlocked < achievements.length ? 'Badges you earn as you type, learn and race.' : 'Every badge unlocked. You’re a KeyRush legend.'}</p>
        </div>
        <div className="ach-count">
          <p><strong>{unlocked}</strong> of {achievements.length} unlocked</p>
          <span aria-hidden="true">{achievements.map((item, index) => <i className={index < unlocked ? 'ach-count-on' : ''} key={item.id} />)}</span>
        </div>
      </header>

      {BADGE_PATHS.map((path, row) => {
        // Earned ones first: a streak and a number of runs can be reached in either order.
        const badges = Object.keys(path.goals).flatMap((id) => achievements.find((item) => item.id === id) ?? [])
          .sort((left, right) => Number(right.unlocked) - Number(left.unlocked));
        const next = badges.find((item) => !item.unlocked);
        return (
          <section className="ach-path" key={path.name}>
            <div>
              <h3>{path.name}</h3>
              <p>{soFar[path.name]}</p>
            </div>
            <ol>
              {badges.map((item, index) => {
                const reached = item.unlocked ? 1 : item === next ? item.progress / item.target : 0;
                return (
                  <li
                    className={`${item.unlocked ? 'ach-on' : ''} ${item === next ? 'ach-next' : ''}`}
                    style={{ '--at': row + index, '--reached': reached } as CSSProperties}
                    title={item.description}
                    key={item.id}
                  >
                    <span className="ach-badge" aria-hidden="true"><AchievementGlyph id={item.id} size={28} /></span>
                    {/* The next badge goes to where it is earned. */}
                    <strong>{item === next ? <Link to={path.to}>{item.title}</Link> : item.title}</strong>
                    <small>{item === next && item.target > 1 ? `${item.progress} of ${item.target}${path.unit ? ` ${path.unit}` : ''}` : path.goals[item.id]}</small>
                    <span className="ach-sr">{item.unlocked ? 'Unlocked' : 'Locked'}</span>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </section>
  );
}
