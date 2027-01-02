import { ArrowRight, BarChart3 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import type { Account, SavedSession, UserStats } from '../../api';
import { buildModeRecords, recommendLessonForKey } from '../../lib/keyStats';
import CertificateList from '../exam/CertificateList';
import { lessons } from '../lessons/lessons';
import { MatchList, winRate } from '../race/RaceRecord';
import Achievements from './Achievements';
import ActivityMap from './ActivityMap';
import DailyTime from './DailyTime';
import PersonalBests from './PersonalBests';
import ProfileHero from './ProfileHero';
import { Rankings, type TryTest } from './Rankings';
import SpeedChart from './SpeedChart';
import SpeedGoal from './SpeedGoal';

const PROGRESS_TABS = [{ id: 'time', label: 'Typing time' }, { id: 'overview', label: 'Overview' }, { id: 'races', label: 'Races' }] as const;

/** My progress: the profile, records and activity, and a tab each for typing time, speed and races. */
export default function ProgressPage({ user, token, stats, sessions, onSelectLesson, onCountryChange, onUsernameChange, onGoalChange, onTryTest }: {
  onTryTest: TryTest;
  onGoalChange: (minutes: number) => Promise<boolean>;
  user: Account | null;
  token: string;
  onCountryChange: (country: string) => void;
  onUsernameChange: (username: string) => Promise<string | null>;
  stats: UserStats | null;
  sessions: SavedSession[];
  onSelectLesson: (lessonId: string) => void;
}) {
  const [query] = useSearchParams();
  const tab = PROGRESS_TABS.find(({ id }) => id === query.get('tab'))?.id ?? 'time';
  if (!user) {
    return (
      <section className="stats-signin">
        <BarChart3 size={25} />
        <div><h2>Your full practice history belongs to you.</h2><p>Sign in to see your personal bests, streaks, race wins and weak keys.</p></div>
        <Link to="/login" className="primary-button">Sign in <ArrowRight size={16} /></Link>
      </section>
    );
  }

  const weakestKey = (stats?.keyStats ?? [])
    .filter(({ attempts, mistakes }) => attempts >= 20 && mistakes >= 3 && mistakes / attempts >= .05)
    .sort((left, right) => right.mistakes / right.attempts - left.mistakes / left.attempts)[0];
  const recommendedLesson = weakestKey ? recommendLessonForKey(weakestKey.key, lessons) : undefined;
  const timeRecords = buildModeRecords(stats?.modeRecords ?? [], 'time', [15, 30, 60, 120]);
  const wordRecords = buildModeRecords(stats?.modeRecords ?? [], 'words', [10, 25, 50, 100]);
  const hasRuns = Boolean(stats?.gamesPlayed);
  const raceStats = stats?.raceStats;
  const lessonsDone = stats?.lessonsCompleted ?? 0;

  return (
    <div className="stats-page pg">
      <ProfileHero user={user} stats={stats} onCountryChange={onCountryChange} onUsernameChange={onUsernameChange} />
      <div className="pg-records">
        <Rankings token={token} country={user.country ?? null} refreshKey={stats?.gamesPlayed ?? 0} onTry={onTryTest} />
        {hasRuns && <PersonalBests time={timeRecords} words={wordRecords} onTry={onTryTest} />}
      </div>

      {hasRuns && <ActivityMap days={stats?.activityDays ?? []} />}

      <nav className="pg-tabs" aria-label="Progress sections">
        {PROGRESS_TABS.map(({ id, label }) => <Link key={id} to={id === 'time' ? '/stats' : `/stats?tab=${id}`} replace aria-current={tab === id ? 'page' : undefined}>{label}</Link>)}
      </nav>
      <div className="pg-panel">
      {tab === 'time' && stats?.typingWeek && <DailyTime week={stats.typingWeek} goal={stats.dailyMinutes} best={stats.bestDay} streak={stats.currentStreak} onGoalChange={onGoalChange} />}
      {tab === 'overview' && <>
        <section className="pg-card" aria-labelledby="pg-speed-title">
          <h2 className="visually-hidden" id="pg-speed-title">Your speed</h2>
          <SpeedChart sessions={sessions} />
        </section>
        <div className="pg-trio">
          <section className="pg-card sp-focus" aria-labelledby="pg-focus-title">
            <div className="pg-card-head"><h2 id="pg-focus-title">Next focus</h2></div>
            {weakestKey && recommendedLesson ? (
              <>
                <div className="sp-key">
                  <kbd>{weakestKey.key === ' ' ? 'Space' : weakestKey.key}</kbd>
                  <div>
                    <strong>{Math.round((1 - weakestKey.mistakes / weakestKey.attempts) * 100)}% accurate</strong>
                    <span className="pg-bar"><span style={{ width: `${(1 - weakestKey.mistakes / weakestKey.attempts) * 100}%` }} /></span>
                    <small>{weakestKey.mistakes} misses in {weakestKey.attempts} presses</small>
                  </div>
                </div>
                <button className="sp-drill" onClick={() => onSelectLesson(recommendedLesson.id)}>Drill it: {recommendedLesson.title} <ArrowRight size={14} /></button>
              </>
            ) : (
              <p className="pg-muted">No weak key stands out right now. Keep typing and we’ll flag one as soon as it does.</p>
            )}
          </section>
          <Link to="/learn" className="pg-card sp-lessons" aria-labelledby="pg-lessons-title">
            <span className="sp-lessons-head"><strong id="pg-lessons-title">Lessons</strong><span>{lessonsDone} / {lessons.length}</span></span>
            <span className="sp-steps" aria-hidden="true">{lessons.map((item, index) => <i key={item.id} className={index < lessonsDone ? 'sp-step-done' : ''} />)}</span>
            <span className="sp-lessons-go">{lessonsDone ? 'Continue learning' : 'Start the first lesson'} <ArrowRight size={14} /></span>
          </Link>
          <SpeedGoal stats={stats} />
        </div>

      <Achievements stats={stats} />
      <CertificateList token={token} />
      </>}
      {tab === 'races' && <>
      <section className="pg-card" aria-labelledby="pg-race-title">
        <h2 className="visually-hidden" id="pg-race-title">Races</h2>
        {raceStats && raceStats.races > 0 ? (
          <div className="tt tt-body">
            <div>
              <p className="tt-now"><strong>{raceStats.wins}</strong> {raceStats.wins === 1 ? 'race won' : 'races won'}</p>
              <span className="tt-bar" aria-hidden="true"><i style={{ width: `${winRate(raceStats)}%` }} /></span>
              <p className="tt-note">{winRate(raceStats)}% win rate</p>
              <div className="tt-rows">
                <p><span>Races</span><b>{raceStats.races}</b></p>
                <p><span>Top 3 finishes</span><b>{raceStats.podiums}</b></p>
                {raceStats.averagePlace ? <p><span>Average place</span><b>{raceStats.averagePlace.toFixed(1)}</b></p> : null}
                <p><span>Win streak</span><span><b>{raceStats.currentWinStreak}</b> now, best {raceStats.bestWinStreak}</span></p>
                <p><span>Best speed</span><span><b>{Math.round(raceStats.bestWpm)}</b> wpm</span></p>
              </div>
            </div>
            <div className="pg-matches">
              <p className="tt-head"><span>Latest races</span><Link to="/game-zone" className="lobby-record-link">Race now <ArrowRight size={14} /></Link></p>
              <MatchList matches={raceStats.recent} limit={10} />
            </div>
          </div>
        ) : (
          <p className="pg-muted">No races yet. Your wins and matches will show up here. <Link to="/game-zone" className="lobby-record-link">Race now <ArrowRight size={14} /></Link></p>
        )}
      </section>
      </>}
      </div>
    </div>
  );
}
