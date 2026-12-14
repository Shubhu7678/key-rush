import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useEffect, type ReactNode } from 'react';
import { ArrowRight, BookOpen, Check, Copy, Crown, Pencil, Flame, Footprints, Gauge, Globe2, Lock, Repeat, Target, TrendingDown, TrendingUp, Trophy, Zap, type LucideIcon } from 'lucide-react';
import { getRankings, type Account, type RankPlace, type SavedSession, type TestRanking, type UserStats } from './api';
import { countries, countryFlag, countryName } from './countries';
import type { ModeRecord } from './keyStats';
import { ordinal } from './RaceRecord';
import { PageSkeleton } from './Loading';
import { buildAchievements, levelInfo, nextSpeedMilestone, nextStreakMilestone, XP_PER_LEVEL, type Achievement, type AchievementIcon } from './progress';

export function formatClock(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor(totalSeconds % 3600 / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':');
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
  const { level, title, intoLevel, fraction, toNext } = levelInfo(xp);
  const joined = user.joinedAt ? new Date(user.joinedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : null;
  return (
    <section className="pf" aria-label="Your profile">
      <div className="pf-top">
        <span className="pg-avatar" aria-hidden="true">
          {user.name.trim().charAt(0).toUpperCase()}
          {user.country && <span className="pg-avatar-flag">{countryFlag(user.country)}</span>}
        </span>
        <div className="pf-who">
          <h1>{user.name}</h1>
          <span>{joined ? `Joined ${joined}` : 'KeyRush typist'}</span>
          <div className="pf-chips">
            <PublicLink username={user.username} onUsernameChange={onUsernameChange} />
            <label className="pg-country">
              <span className="visually-hidden">Country</span>
              <Globe2 size={13} aria-hidden="true" />
              <select value={user.country ?? ''} onChange={(event) => event.target.value && onCountryChange(event.target.value)}>
                {!user.country && <option value="">Choose your country</option>}
                {countries.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
              </select>
            </label>
          </div>
        </div>
        <dl className="pf-stats">
          <div><dt>Tests</dt><dd>{(stats?.gamesPlayed ?? 0).toLocaleString()}</dd></div>
          <div><dt>Time typing</dt><dd>{formatClock(stats?.totalDurationSeconds ?? 0)}</dd></div>
          <div><dt>Avg speed</dt><dd>{Math.round(stats?.averageWpm ?? 0)}<small>wpm</small></dd></div>
          <div><dt>Races won</dt><dd>{stats?.raceStats?.wins ?? 0}</dd></div>
        </dl>
      </div>
      <div className="pf-level" role="progressbar" aria-label={`Level ${level}`} aria-valuemin={0} aria-valuemax={XP_PER_LEVEL} aria-valuenow={intoLevel}>
        <strong>Level {level} · {title}</strong>
        <span className="pf-level-bar"><span style={{ width: `${fraction * 100}%` }} /></span>
        <small>{toNext} XP to level {level + 1}</small>
      </div>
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

function RankStat({ label, place, icon }: { label: string; place: RankPlace | null; icon: ReactNode }) {
  return (
    <div className={`rc-stat ${place?.rank === 1 && place.total > 1 ? 'rc-stat-top' : ''}`}>
      <span>{icon}{label}</span>
      <strong>{place ? <>{place.rank === 1 && <Crown size={16} aria-hidden="true" />}{ordinal(place.rank)}</> : '–'}</strong>
      <small>{!place ? 'Set your country' : place.total >= 10 ? `${topShare(place)} of ${place.total.toLocaleString()}` : `of ${place.total}`}</small>
    </div>
  );
}

function rankHint(test: TestRanking, countryLabel: string | null) {
  if (!test.world || test.best === null) return '';
  // Being first on a board with nobody else on it isn't a win yet, so say what would make it one.
  if (test.world.total === 1) return 'First on this board. Invite a friend to take you on.';
  const worldGap = gapTo(test.world, test.best);
  if (worldGap !== null) return `+${worldGap} WPM to pass the next typist`;
  const countryGap = gapTo(test.country, test.best);
  if (countryLabel && countryGap !== null) return `World #1. +${countryGap} WPM to climb in ${countryLabel}`;
  return 'You’re number one. Defend it!';
}

/** One card per timed test. `own` adds the prompts that only make sense on your own page. */
export function RankCards({ tests, country, own = false }: { tests: TestRanking[]; country: string | null; own?: boolean }) {
  const countryLabel = country ? countryName(country) : null;
  return (
    <div className="rc-grid">
      {tests.map((test) => {
        const champion = Boolean(test.world && test.world.rank === 1 && test.world.total > 1);
        return (
          <article className={`rc ${champion ? 'rc-champion' : ''} ${test.best === null ? 'rc-empty' : ''}`} key={test.seconds}>
            <header>
              <h3>{test.seconds} seconds</h3>
              <p>{test.best === null ? <span>Not ranked yet</span> : <><strong>{Math.round(test.best)}</strong> wpm</>}</p>
            </header>
            {test.best === null ? (
              <p className="rc-invite">{test.players ? `${test.players.toLocaleString()} ${test.players === 1 ? 'typist is' : 'typists are'} on this board.` : 'Nobody is on this board yet.'} One test puts you there.</p>
            ) : (
              <div className="rc-stats">
                <RankStat label="World" place={test.world} icon={<Globe2 size={12} aria-hidden="true" />} />
                <RankStat label={countryLabel ?? 'Country'} place={test.country} icon={country ? <span aria-hidden="true">{countryFlag(country)}</span> : <Globe2 size={12} aria-hidden="true" />} />
              </div>
            )}
            {own && (
              <footer>
                <span>{rankHint(test, countryLabel)}</span>
                <Link to="/" aria-label={`Play a ${test.seconds} second test`}>Play {test.seconds}s <ArrowRight size={13} /></Link>
              </footer>
            )}
          </article>
        );
      })}
    </div>
  );
}

export function Rankings({ token, country, refreshKey }: { token: string; country: string | null; refreshKey: number }) {
  const [tests, setTests] = useState<TestRanking[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    getRankings(token).then((result) => { if (!cancelled) setTests(result.tests); }).catch(() => { if (!cancelled) setTests([]); });
    return () => { cancelled = true; };
  }, [token, country, refreshKey]);
  return (
    <section className="pg-card pg-ranks" aria-labelledby="pg-ranks-title">
      <div className="pg-card-head">
        <h2 id="pg-ranks-title">All-time leaderboards</h2>
        <Link to="/leaderboard" className="lobby-record-link">Full leaderboard <ArrowRight size={14} /></Link>
      </div>
      {tests === null ? <PageSkeleton shape="rows" label="Loading your rankings" /> : <RankCards tests={tests} country={country} own />}
    </section>
  );
}

function BestCell({ record, unit }: { record: ModeRecord; unit: string }) {
  if (!record.runs) {
    return <Link to="/" className="pg-best pg-best-empty"><span>{record.target} {unit}</span><strong>–</strong><small>Try it</small></Link>;
  }
  return (
    <div className="pg-best" tabIndex={0}>
      <span>{record.target} {unit}</span>
      <strong>{Math.round(record.bestWpm)}</strong>
      <small>{record.bestAccuracy !== null ? `${Math.round(record.bestAccuracy)}%` : `${Math.round(record.averageAccuracy)}% avg`}</small>
      <div className="pg-best-detail" aria-hidden="true">
        <span>{record.target} {unit}</span>
        <b>{Math.round(record.bestWpm)} wpm</b>
        <b>{record.bestAccuracy !== null ? Math.round(record.bestAccuracy) : Math.round(record.averageAccuracy)}% acc</b>
        <b>{Math.round(record.averageWpm)} avg</b>
        <b>{record.runs} {record.runs === 1 ? 'run' : 'runs'}</b>
        {record.bestAt && <span>{new Date(record.bestAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</span>}
      </div>
    </div>
  );
}

export function PersonalBests({ time, words }: { time: ModeRecord[]; words: ModeRecord[] }) {
  return (
    <section className="pg-bests" aria-label="Personal bests">
      <div className="pg-bests-group">{time.map((record) => <BestCell record={record} unit="seconds" key={record.target} />)}</div>
      <div className="pg-bests-group">{words.map((record) => <BestCell record={record} unit="words" key={record.target} />)}</div>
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

export function GoalRow({ stats }: { stats: UserStats | null }) {
  const best = Math.round(stats?.bestWpm ?? 0);
  const speedTarget = nextSpeedMilestone(best);
  const todayRuns = stats?.todayRuns ?? 0;
  const dailyGoal = stats?.dailyGoal ?? 3;
  const streak = stats?.currentStreak ?? 0;
  const streakTarget = nextStreakMilestone(streak);
  const practicedToday = todayRuns > 0;
  return (
    <section className="pg-goals" aria-label="Your next goals">
      <GoalCard icon={Gauge} title={`Reach ${speedTarget} WPM`} value={best} target={speedTarget}
        note={best ? `${speedTarget - best} to go · best ${best}` : 'Set your first speed record'}
        action="Speed test" to="/" />
      <GoalCard icon={Target} title={`${dailyGoal} runs today`} value={todayRuns} target={dailyGoal} done={todayRuns >= dailyGoal}
        note={todayRuns >= dailyGoal ? 'Done. Extra runs still earn XP' : `${todayRuns} of ${dailyGoal} done`}
        action={todayRuns >= dailyGoal ? 'Keep going' : 'Play a run'} to="/" />
      <GoalCard icon={Flame} title={streak ? `${streakTarget}-day streak` : 'Start a streak'} value={streak} target={streakTarget}
        note={!streak ? 'Practice two days in a row' : practicedToday ? `Day ${streak} done · back tomorrow` : `Play today to keep ${streak} ${streak === 1 ? 'day' : 'days'}`}
        action={practicedToday ? 'Practice more' : 'Save my streak'} to="/learn" />
    </section>
  );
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
    <div className="pg-chart">
      <dl className="sp-stats">
        <div><dt>Recent average</dt><dd>{Math.round(recent)}<small>WPM</small></dd></div>
        <div><dt>Best of these</dt><dd>{Math.round(best)}<small>WPM</small></dd></div>
        <div><dt>Trend</dt><dd className={change > 0 ? 'sp-up' : change < 0 ? 'sp-down' : ''}>
          {change > 0 ? <TrendingUp size={18} aria-hidden="true" /> : change < 0 ? <TrendingDown size={18} aria-hidden="true" /> : null}
          {change > 0 ? '+' : ''}{change}<small>WPM</small>
        </dd></div>
      </dl>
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
  );
}

const ACHIEVEMENT_ICONS: Record<AchievementIcon, LucideIcon> = { first: Footprints, speed: Zap, runs: Repeat, streak: Flame, lessons: BookOpen, race: Trophy };

function Medal({ item, size = 68 }: { item: Achievement; size?: number }) {
  const Icon = ACHIEVEMENT_ICONS[item.icon];
  const ring = 2 * Math.PI * 30;
  const share = item.progress / item.target;
  return (
    <span className={`medal medal-${item.rank} ${item.unlocked ? 'medal-on' : ''}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 68 68" aria-hidden="true">
        <circle cx="34" cy="34" r="30" className="medal-track" />
        <circle cx="34" cy="34" r="30" className="medal-ring" strokeDasharray={ring} strokeDashoffset={ring * (1 - (item.unlocked ? 1 : share))} />
      </svg>
      <span className="medal-face"><Icon size={size * .34} aria-hidden="true" /></span>
      {item.unlocked
        ? <span className="medal-mark"><Check size={11} strokeWidth={3.5} aria-hidden="true" /></span>
        : <span className="medal-mark medal-mark-locked"><Lock size={10} aria-hidden="true" /></span>}
    </span>
  );
}

export function Achievements({ stats }: { stats: UserStats | null }) {
  const achievements = buildAchievements(stats);
  const unlocked = achievements.filter((item) => item.unlocked).length;
  // The locked badge closest to done is the one worth pointing at.
  const next = achievements.filter((item) => !item.unlocked).sort((left, right) => right.progress / right.target - left.progress / left.target)[0];
  return (
    <section className="pg-card ach" aria-labelledby="pg-badges-title">
      <div className="ach-head">
        <h2 id="pg-badges-title">Achievements</h2>
        <span className="ach-bar" role="progressbar" aria-label="Achievements unlocked" aria-valuemin={0} aria-valuemax={achievements.length} aria-valuenow={unlocked}>
          <span style={{ width: `${unlocked / achievements.length * 100}%` }} />
        </span>
        <span className="ach-count"><strong>{unlocked}</strong> / {achievements.length}</span>
      </div>

      {next ? (
        <div className="ach-next">
          <Medal item={next} size={54} />
          <div>
            <small>Next to unlock</small>
            <strong>{next.title}</strong>
            <span>{next.description} · {next.target - next.progress} to go</span>
          </div>
          <Link to={next.icon === 'lessons' ? '/learn' : next.icon === 'race' ? '/game-zone' : '/'} className="ach-go">Go for it <ArrowRight size={14} /></Link>
        </div>
      ) : <p className="ach-done"><Trophy size={16} /> Every badge unlocked. You’re a KeyRush legend.</p>}

      <ul className="ach-wall">
        {achievements.map((item) => (
          <li className={item.unlocked ? 'ach-on' : ''} key={item.id}>
            <Medal item={item} />
            <strong>{item.title}</strong>
            <span>{item.description}</span>
            <small className={`ach-tag ach-tag-${item.rank}`}>{item.unlocked ? item.rank : `${item.progress} / ${item.target}`}</small>
          </li>
        ))}
      </ul>
    </section>
  );
}
