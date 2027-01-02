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
import { t, tx } from '../../lib/i18n';

const PROGRESS_TABS = [{ id: 'time', label: t('Typing time') }, { id: 'overview', label: t('Overview') }, { id: 'races', label: t('Races') }] as const;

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
        <div><h2>{t('Your full practice history belongs to you.')}</h2><p>{t('Sign in to see your personal bests, streaks, race wins and weak keys.')}</p></div>
        <Link to="/login" className="primary-button">{t('Sign in')} <ArrowRight size={16} /></Link>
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
        {hasRuns && <PersonalBests time={timeRecords} words={wordRecords} onTry={onTryTest} owner={user} token={token} />}
        {stats?.hindiRecords?.length ? <PersonalBests hindi time={buildModeRecords(stats.hindiRecords, 'time', [15, 30, 60, 120])} words={buildModeRecords(stats.hindiRecords, 'words', [10, 25, 50, 100])} owner={user} token={token} /> : null}
      </div>

      {hasRuns && <ActivityMap days={stats?.activityDays ?? []} />}

      <nav className="pg-tabs" aria-label={t('Progress sections')}>
        {PROGRESS_TABS.map(({ id, label }) => <Link key={id} to={id === 'time' ? '/stats' : `/stats?tab=${id}`} replace aria-current={tab === id ? 'page' : undefined}>{label}</Link>)}
      </nav>
      <div className="pg-panel">
      {tab === 'time' && stats?.typingWeek && <DailyTime week={stats.typingWeek} goal={stats.dailyMinutes} best={stats.bestDay} streak={stats.currentStreak} onGoalChange={onGoalChange} />}
      {tab === 'overview' && <>
        <section className="pg-card" aria-labelledby="pg-speed-title">
          <h2 className="visually-hidden" id="pg-speed-title">{t('Your speed')}</h2>
          <SpeedChart sessions={sessions} />
        </section>
        <div className="pg-trio">
          <section className="pg-card sp-focus" aria-labelledby="pg-focus-title">
            <div className="pg-card-head"><h2 id="pg-focus-title">{t('Next focus')}</h2></div>
            {weakestKey && recommendedLesson ? (
              <>
                <div className="sp-key">
                  <kbd>{weakestKey.key === ' ' ? t('Space') : weakestKey.key}</kbd>
                  <div>
                    <strong>{t('{0}% accurate', Math.round((1 - weakestKey.mistakes / weakestKey.attempts) * 100))}</strong>
                    <span className="pg-bar"><span style={{ width: `${(1 - weakestKey.mistakes / weakestKey.attempts) * 100}%` }} /></span>
                    <small>{t('{0} misses in {1} presses', weakestKey.mistakes, weakestKey.attempts)}</small>
                  </div>
                </div>
                <button className="sp-drill" onClick={() => onSelectLesson(recommendedLesson.id)}>{t('Drill it: {0}', t(recommendedLesson.title))} <ArrowRight size={14} /></button>
              </>
            ) : (
              <p className="pg-muted">{t('No weak key stands out right now. Keep typing and we’ll flag one as soon as it does.')}</p>
            )}
          </section>
          <Link to="/learn" className="pg-card sp-lessons" aria-labelledby="pg-lessons-title">
            <span className="sp-lessons-head"><strong id="pg-lessons-title">{t('Lessons')}</strong><span>{lessonsDone} / {lessons.length}</span></span>
            <span className="sp-steps" aria-hidden="true">{lessons.map((item, index) => <i key={item.id} className={index < lessonsDone ? 'sp-step-done' : ''} />)}</span>
            <span className="sp-lessons-go">{lessonsDone ? t('Continue learning') : t('Start the first lesson')} <ArrowRight size={14} /></span>
          </Link>
          <SpeedGoal stats={stats} />
        </div>

      <Achievements stats={stats} />
      <CertificateList token={token} />
      </>}
      {tab === 'races' && <>
      <section className="pg-card" aria-labelledby="pg-race-title">
        <h2 className="visually-hidden" id="pg-race-title">{t('Races')}</h2>
        {raceStats && raceStats.races > 0 ? (
          <div className="tt tt-body">
            <div>
              <p className="tt-now"><strong>{raceStats.wins}</strong> {raceStats.wins === 1 ? t('race won') : t('races won')}</p>
              <span className="tt-bar" aria-hidden="true"><i style={{ width: `${winRate(raceStats)}%` }} /></span>
              <p className="tt-note">{t('{0}% win rate', winRate(raceStats))}</p>
              <div className="tt-rows">
                <p><span>{t('Races')}</span><b>{raceStats.races}</b></p>
                <p><span>{t('Top 3 finishes')}</span><b>{raceStats.podiums}</b></p>
                {raceStats.averagePlace ? <p><span>{t('Average place')}</span><b>{raceStats.averagePlace.toFixed(1)}</b></p> : null}
                <p><span>{t('Win streak')}</span><span>{tx('{0} now, best {1}', <b>{raceStats.currentWinStreak}</b>, raceStats.bestWinStreak)}</span></p>
                <p><span>{t('Best speed')}</span><span>{tx('{0} wpm', <b>{Math.round(raceStats.bestWpm)}</b>)}</span></p>
              </div>
            </div>
            <div className="pg-matches">
              <p className="tt-head"><span>{t('Latest races')}</span><Link to="/game-zone" className="lobby-record-link">{t('Race now')} <ArrowRight size={14} /></Link></p>
              <MatchList matches={raceStats.recent} limit={10} />
            </div>
          </div>
        ) : (
          <p className="pg-muted">{tx('No races yet. Your wins and matches will show up here. {0}', <Link to="/game-zone" className="lobby-record-link">{t('Race now')} <ArrowRight size={14} /></Link>)}</p>
        )}
      </section>
      </>}
      </div>
    </div>
  );
}
