import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useEffect, type ReactNode } from 'react';
import { ArrowRight, BookOpen, Check, Copy, Crown, Pencil, Flame, Footprints, Gauge, Globe2, Lock, Repeat, Target, Trophy, TrendingUp, Zap, type LucideIcon } from 'lucide-react';
import { getRankings, type Account, type RankPlace, type SavedSession, type TestRanking, type UserStats } from './api';
import { countries, countryFlag, countryName } from './countries';
import type { ModeRecord } from './keyStats';
import { ordinal } from './RaceRecord';
import { PageSkeleton } from './Loading';
import { buildAchievements, levelInfo, nextSpeedMilestone, nextStreakMilestone, XP_PER_LEVEL, type AchievementIcon } from './progress';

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
  const { level, title, intoLevel, fraction } = levelInfo(xp);
  const joined = user.joinedAt ? new Date(user.joinedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : null;
  return (
    <section className="pg-profile" aria-label="Your profile">
      <div className="pg-profile-id">
        <div className="pg-profile-top">
          <span className="pg-avatar" aria-hidden="true">
            {user.name.trim().charAt(0).toUpperCase()}
            {user.country && <span className="pg-avatar-flag">{countryFlag(user.country)}</span>}
          </span>
          <div className="pg-profile-name">
            <h1>{user.name}</h1>
            <span>{joined ? `Joined ${joined}` : 'KeyRush typist'} · {title}</span>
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
        <div className="pg-level" role="progressbar" aria-label={`Level ${level}`} aria-valuemin={0} aria-valuemax={XP_PER_LEVEL} aria-valuenow={intoLevel}>
          <strong>{level}</strong>
          <span className="pg-level-bar"><span style={{ width: `${fraction * 100}%` }} /></span>
          <small>{intoLevel}/{XP_PER_LEVEL} XP</small>
        </div>
      </div>
      <dl className="pg-profile-stats">
        <div><dt>Tests completed</dt><dd>{(stats?.gamesPlayed ?? 0).toLocaleString()}</dd></div>
        <div><dt>Time typing</dt><dd>{formatClock(stats?.totalDurationSeconds ?? 0)}</dd></div>
        <div><dt>Average speed</dt><dd>{Math.round(stats?.averageWpm ?? 0)}<small>wpm</small></dd></div>
        <div><dt>Races won</dt><dd>{stats?.raceStats?.wins ?? 0}</dd></div>
      </dl>
    </section>
  );
}

function topShare(place: RankPlace) {
  const share = place.rank / place.total * 100;
  return `Top ${share < 10 ? share.toFixed(2).replace(/\.?0+$/, '') : Math.round(share)}%`;
}

export function RankCell({ label, place, icon }: { label: string; place: RankPlace | null; icon: ReactNode }) {
  if (!place) return <div className="pg-rank-cell pg-rank-cell-empty"><span className="pg-rank-label">{icon}{label}</span><strong>–</strong><small>Set your country to get a national rank</small></div>;
  return (
    <div className={`pg-rank-cell ${place.rank === 1 ? 'pg-rank-cell-top' : ''}`}>
      <span className="pg-rank-label">{icon}{label}</span>
      <strong>{place.rank === 1 && <Crown size={20} aria-hidden="true" />}{ordinal(place.rank)}</strong>
      <small>{place.total >= 10 ? `${topShare(place)} of ${place.total.toLocaleString()} typists` : `of ${place.total} ${place.total === 1 ? 'typist' : 'typists'}`}</small>
    </div>
  );
}

function gapTo(place: RankPlace | null, best: number) {
  if (!place || place.rank === 1 || place.nextWpm === null) return null;
  return Math.max(1, Math.floor(place.nextWpm - best) + 1);
}

function climbHint(test: TestRanking, countryLabel: string | null) {
  if (!test.world || test.best === null) return null;
  const worldGap = gapTo(test.world, test.best);
  const countryGap = gapTo(test.country, test.best);
  const parts = [
    worldGap === null ? 'You hold the world #1 spot. Defend it!' : `+${worldGap} WPM to pass the next typist worldwide`,
  ];
  if (countryLabel && test.country) parts.push(countryGap === null ? `you lead ${countryLabel}` : `+${countryGap} WPM to climb in ${countryLabel}`);
  return parts.join(' · ');
}

export function Rankings({ token, country, refreshKey }: { token: string; country: string | null; refreshKey: number }) {
  const [tests, setTests] = useState<TestRanking[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    getRankings(token).then((result) => { if (!cancelled) setTests(result.tests); }).catch(() => { if (!cancelled) setTests([]); });
    return () => { cancelled = true; };
  }, [token, country, refreshKey]);
  const countryLabel = country ? countryName(country) : null;
  return (
    <section className="pg-card pg-ranks" aria-labelledby="pg-ranks-title">
      <div className="pg-card-head">
        <h2 id="pg-ranks-title">All-time leaderboards</h2>
        <Link to="/" className="primary-button compact-button pg-climb"><TrendingUp size={14} /> Climb the ranks</Link>
      </div>
      {tests === null ? <PageSkeleton shape="rows" label="Loading your rankings" /> : (
        <div className="pg-rank-rows">
          {tests.map((test) => {
            const label = `${test.seconds} seconds`;
            if (test.best === null) {
              return (
                <div className="pg-rank-row pg-rank-row-empty" key={test.seconds}>
                  <div className="pg-rank-test"><strong>{label}</strong><span>Not ranked yet</span></div>
                  <p>Finish one {label} test to join {test.players ? `${test.players.toLocaleString()} ranked ${test.players === 1 ? 'typist' : 'typists'}` : 'the leaderboard'}.</p>
                  <Link to="/" className="lobby-record-link">Play {test.seconds}s test <ArrowRight size={14} /></Link>
                </div>
              );
            }
            return (
              <div className="pg-rank-row" key={test.seconds}>
                <div className="pg-rank-test"><strong>{label}</strong><span><b>{Math.round(test.best)}</b> wpm best</span></div>
                <RankCell label="World" place={test.world} icon={<Globe2 size={13} aria-hidden="true" />} />
                <RankCell label={countryLabel ?? 'Country'} place={test.country} icon={country ? <span aria-hidden="true">{countryFlag(country)}</span> : <Globe2 size={13} aria-hidden="true" />} />
                <p className="pg-rank-hint">{climbHint(test, countryLabel)}</p>
              </div>
            );
          })}
        </div>
      )}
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
  return (
    <Link to={to} className={`pg-goal ${done ? 'pg-goal-done' : ''}`}>
      <span className="pg-goal-icon"><Icon size={18} /></span>
      <span className="pg-goal-title">{title}</span>
      <span className="pg-goal-bar"><span style={{ width: `${Math.min(100, target ? value / target * 100 : 0)}%` }} /></span>
      <span className="pg-goal-note">{note}</span>
      <span className="pg-goal-action">{action} <ArrowRight size={13} /></span>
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
        note={best ? `Your best is ${best} WPM, ${speedTarget - best} to go` : 'Set your first speed record'}
        action="Speed test" to="/" />
      <GoalCard icon={Target} title={`${dailyGoal} runs today`} value={todayRuns} target={dailyGoal} done={todayRuns >= dailyGoal}
        note={todayRuns >= dailyGoal ? 'Done for today. Extra runs still earn XP' : `${dailyGoal - todayRuns} more ${dailyGoal - todayRuns === 1 ? 'run' : 'runs'} to hit today’s goal`}
        action={todayRuns >= dailyGoal ? 'Keep going' : 'Play a run'} to="/" />
      <GoalCard icon={Flame} title={streak ? `${streakTarget}-day streak` : 'Start a streak'} value={streak} target={streakTarget}
        note={!streak ? 'Practice two days in a row' : practicedToday ? `Day ${streak} done. Come back tomorrow` : `Practice today to keep your ${streak}-day streak`}
        action={practicedToday ? 'Practice more' : 'Save my streak'} to="/learn" />
    </section>
  );
}

const SPEED_MODES = new Set(['time', 'words', 'quote', 'race']);

export function SpeedChart({ sessions }: { sessions: SavedSession[] }) {
  const runs = sessions.filter((session) => SPEED_MODES.has(session.mode)).slice(0, 20).reverse();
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
  const best = Math.max(...runs.map((run) => run.wpm));
  const top = Math.max(10, Math.ceil(best * 1.15 / 10) * 10);
  const x = (index: number) => index / (runs.length - 1) * 100;
  const y = (wpm: number) => 100 - wpm / top * 100;
  const line = runs.map((run, index) => `${index ? 'L' : 'M'}${x(index)} ${y(run.wpm)}`).join(' ');
  const firstAvg = runs.slice(0, 3).reduce((total, run) => total + run.wpm, 0) / Math.min(3, runs.length);
  const lastAvg = runs.slice(-3).reduce((total, run) => total + run.wpm, 0) / Math.min(3, runs.length);
  const change = Math.round(lastAvg - firstAvg);
  const active = hover === null ? null : runs[hover];
  return (
    <div className="pg-chart">
      <p className={`pg-chart-trend ${change > 0 ? 'pg-chart-up' : ''}`}>
        {change > 0 ? `Up ${change} WPM` : change < 0 ? `${Math.abs(change)} WPM below your early runs` : 'Holding steady'}
        <span>{change > 0 ? ' compared with your first runs here. Keep it going!' : change < 0 ? '. A warm-up lesson usually helps.' : ' across your recent runs.'}</span>
      </p>
      <div className="pg-chart-plot"
        onMouseMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          setHover(Math.round((event.clientX - box.left) / box.width * (runs.length - 1)));
        }}
        onMouseLeave={() => setHover(null)}>
        {[top, top / 2, 0].map((value) => (
          <span className="pg-chart-grid" key={value} style={{ top: `${y(value)}%` }}><i>{value}</i></span>
        ))}
        <span className="pg-chart-best" style={{ top: `${y(best)}%` }}><i>Best {Math.round(best)}</i></span>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`Speed over your last ${runs.length} runs, from ${Math.round(runs[0].wpm)} to ${Math.round(runs[runs.length - 1].wpm)} WPM`}>
          <path className="pg-chart-area" d={`${line} L100 100 L0 100 Z`} />
          <path className="pg-chart-line" d={line} vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="pg-chart-dot pg-chart-dot-last" style={{ left: `${x(runs.length - 1)}%`, top: `${y(runs[runs.length - 1].wpm)}%` }} />
        {active && hover !== null && (
          <>
            <span className="pg-chart-cross" style={{ left: `${x(hover)}%` }} />
            <span className="pg-chart-dot" style={{ left: `${x(hover)}%`, top: `${y(active.wpm)}%` }} />
            <span className={`pg-chart-tip ${x(hover) > 70 ? 'pg-chart-tip-left' : ''}`} style={{ left: `${x(hover)}%`, top: `${y(active.wpm)}%` }}>
              <strong>{Math.round(active.wpm)} WPM</strong>
              <span>{Math.round(active.accuracy)}% accuracy · {active.mode === 'race' ? 'race' : `${active.mode} test`}</span>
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

export function Achievements({ stats }: { stats: UserStats | null }) {
  const achievements = buildAchievements(stats);
  const unlocked = achievements.filter((item) => item.unlocked).length;
  return (
    <section className="pg-card" aria-labelledby="pg-badges-title">
      <div className="pg-card-head">
        <h2 id="pg-badges-title">Achievements</h2>
        <span>{unlocked} of {achievements.length} unlocked</span>
      </div>
      <ul className="pg-badges">
        {achievements.map((item) => {
          const Icon = ACHIEVEMENT_ICONS[item.icon];
          return (
            <li className={`pg-badge ${item.unlocked ? 'pg-badge-on' : ''}`} key={item.id}>
              <span className="pg-badge-icon">{item.unlocked ? <Icon size={20} /> : <><Icon size={20} /><Lock size={11} className="pg-badge-lock" /></>}</span>
              <strong>{item.title}</strong>
              <span>{item.description}</span>
              {!item.unlocked && (
                <span className="pg-badge-progress"><span className="pg-goal-bar"><span style={{ width: `${item.progress / item.target * 100}%` }} /></span><small>{item.progress}/{item.target}</small></span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
