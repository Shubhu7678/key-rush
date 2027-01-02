import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import type { UserStats } from '../../api';
import { AchievementGlyph } from '../../components/AchievementIcons';
import { useSeen } from '../../components/motion';
import { plural } from '../../lib/format';
import { buildAchievements } from '../../lib/progress';

/** Badges that build on each other sit on one line. `goals` are what each badge asks for, in a few words. */
const BADGE_PATHS: Array<{ name: string; to: string; unit?: string; goals: Record<string, string> }> = [
  { name: 'Speed', to: '/', unit: 'wpm', goals: { 'wpm-10': '10 wpm', 'wpm-20': '20 wpm', 'wpm-30': '30 wpm', 'wpm-50': '50 wpm', 'wpm-70': '70 wpm', 'wpm-100': '100 wpm' } },
  { name: 'Practice', to: '/', goals: { 'first-run': 'First run', 'streak-3': '3 days in a row', 'streak-7': '7 days in a row', 'runs-50': '50 runs' } },
  { name: 'Lessons', to: '/learn', goals: { 'lesson-first': 'First lesson', 'lessons-5': '5 lessons', 'lessons-25': 'All 25 lessons' } },
  { name: 'Racing', to: '/game-zone', goals: { 'race-first': 'First online race', 'race-win': 'Win a race' } },
];

export default function Achievements({ stats }: { stats: UserStats | null }) {
  const [ref, seen] = useSeen<HTMLElement>();
  const achievements = buildAchievements(stats);
  const unlocked = achievements.filter((item) => item.unlocked).length;
  const wins = stats?.raceStats?.wins ?? 0;
  const runs = stats?.gamesPlayed ?? 0;
  const soFar: Record<string, string> = {
    Speed: stats?.bestWpm ? `Best ${Math.round(stats.bestWpm)} wpm` : 'No runs yet',
    Practice: plural(runs, 'run'),
    Lessons: `${stats?.lessonsCompleted ?? 0} of 25 done`,
    Racing: plural(wins, 'win'),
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
