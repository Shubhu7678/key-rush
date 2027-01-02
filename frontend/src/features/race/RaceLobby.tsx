import type { CSSProperties } from 'react';
import { ArrowRight, Eye, Flag, Flame, LoaderCircle, Trophy, Users, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { RaceStats } from '../../api';
import { formatWhen, ordinal } from '../../lib/format';
import { OnlineHere } from './OnlineMenu';
import RaceCar from './RaceCar';
import { describeMatch, winRate } from './RaceRecord';
import { RIVAL_COLORS } from './rivals';
import { t, tx } from '../../lib/i18n';

interface RaceLobbyProps {
  token: string;
  online: number | null;
  raceStats: RaceStats | null;
  searching: boolean;
  /** Why no race was found, or ''. */
  error: string;
  onFind: () => void;
}

/** Before a race: the button that finds one, and how the last ones went. */
export default function RaceLobby({ token, online, raceStats, searching, error, onFind }: RaceLobbyProps) {
  const hasRecord = Boolean(token && raceStats && raceStats.races > 0);
  const recent = raceStats?.recent.slice(0, 5) ?? [];
  const topSpeed = Math.max(1, ...recent.map((match) => match.wpm));
  return (
    <div className="game-zone lobby">
      <section className="rl-hero">
        <header className="rl-top-line">
          <div>
            <h1>{t('Race to the finish')}</h1>
            <p>{t('Everyone types the same text. Every correct letter drives your car, and the first across the line wins.')}</p>
          </div>
          <div className="lobby-cta">
            <span className="lobby-hint">{tx('or press {0}', <kbd>{t('Enter')}</kbd>)}</span>
            <button className="primary-button lobby-join" onClick={onFind} disabled={searching}>
              {searching ? <><LoaderCircle className="spin-icon" size={18} /> {t('Finding racers…')}</> : <>{t('Find a race')} <ArrowRight size={18} /></>}
            </button>
          </div>
        </header>
        {error && <p className="arena-error" role="alert">{error}</p>}
        <div className="rl-road" aria-hidden="true">
          {['var(--fill)', ...RIVAL_COLORS].map((color, lane) => (
            <div className="rl-lane" key={color}>
              <span className="rl-car">
                <b>{[t('You'), 'Milo', 'Nova', 'Pip'][lane]}</b>
                <RaceCar color={color} />
              </span>
            </div>
          ))}
          <span className="rl-finish" />
        </div>
      </section>

      <Link to="/room" className="rl-friends"><Users size={20} aria-hidden="true" /><span><strong>{t('Race with friends')}</strong><small>{t('Send one link. Up to 20 people, no account needed.')}</small></span><ArrowRight size={18} aria-hidden="true" /></Link>

      <OnlineHere online={online} token={token} />

      {hasRecord && raceStats ? (
        <>
          {/* The rate counts only races with a saved place, so no total is shown beside it that would not add up. */}
          <dl className="rl-stats" aria-label={t('Your race record')}>
            <div><dt>{t('Wins')}</dt><dd>{raceStats.wins}</dd></div>
            <div title={raceStats.rankedRaces < raceStats.races ? t('Based on the {0} races with a saved place', raceStats.rankedRaces) : undefined}><dt>{t('Win rate')}</dt><dd>{raceStats.rankedRaces ? <>{winRate(raceStats)}<small>%</small></> : '–'}</dd></div>
            <div><dt>{t('Win streak')}</dt><dd><Flame size={20} aria-hidden="true" />{raceStats.currentWinStreak}</dd></div>
            <div><dt>{t('Best speed')}</dt><dd>{Math.round(raceStats.bestWpm)}<small>{t('WPM')}</small></dd></div>
          </dl>

          <section className="rl-recent" aria-labelledby="rl-recent-title">
            <header>
              <h2 id="rl-recent-title">{t('Recent races')}</h2>
              <Link to="/stats?tab=races" className="lobby-record-link">{t('All matches')} <ArrowRight size={14} /></Link>
            </header>
            <ol>
              {recent.map((match, index) => (
                <li className={match.wpm === topSpeed ? 'lbt-mine' : ''} style={{ '--share': match.wpm / topSpeed, '--order': index } as CSSProperties} key={match.id}>
                  <span className={`rl-place ${match.place === 1 ? 'rl-place-win' : ''}`} title={describeMatch(match)}>{match.place === 1 && <Trophy size={14} aria-hidden="true" />}{match.place ? ordinal(match.place) : '–'}</span>
                  <time className="rl-when" dateTime={match.createdAt}>{formatWhen(match.createdAt)}</time>
                  <span className="lbt-lane"><i className="lbt-bar" aria-hidden="true" /><span className="lbt-num">{tx('{0} wpm', <strong>{Math.round(match.wpm)}</strong>)}</span></span>
                  <span className="lbt-num lbt-extra" title={t('Accuracy')}>{Math.round(match.accuracy)}%<span className="visually-hidden"> {t('accuracy')}</span></span>
                  <span className="lbt-num lbt-extra">{t('+{0} XP', match.xpEarned)}</span>
                </li>
              ))}
            </ol>
          </section>
        </>
      ) : (
        <>
          <section className="rl-new lobby-record-empty" aria-label={t('Your race record')}>
            <Trophy size={20} />
            <div>
              <strong>{token ? t('Your first win is one race away.') : t('Sign in to keep your wins.')}</strong>
              <span>{token ? t('Wins, places and every match you play will show up here.') : t('You can race as a guest, but only signed-in racers get a win record and match history.')}</span>
            </div>
            {!token && <Link to="/login" className="secondary-button">{t('Sign in')}</Link>}
          </section>
          {/* Only someone without a record needs the rules spelled out. */}
          <ol className="rl-steps" aria-label={t('How races work')}>
            <li><Eye size={16} aria-hidden="true" /><div><strong>{t('Read ahead')}</strong><p>{t('The text shows during a 5-second countdown.')}</p></div></li>
            <li><Zap size={16} aria-hidden="true" /><div><strong>{t('Type it exactly')}</strong><p>{t('Only correct letters count toward your speed.')}</p></div></li>
            <li><Flag size={16} aria-hidden="true" /><div><strong>{t('Cross the line first')}</strong><p>{t('No one online? Bots fill the lanes in seconds.')}</p></div></li>
          </ol>
        </>
      )}

      <p className="rl-rewards">
        <span>{tx('1st place {0}', <b>{t('+15 XP')}</b>)}</span>
        <span>{tx('2nd place {0}', <b>{t('+5 XP')}</b>)}</span>
        <Link to="/league" className="lobby-record-link">{t('Race XP counts in your league')} <ArrowRight size={14} /></Link>
      </p>
    </div>
  );
}
