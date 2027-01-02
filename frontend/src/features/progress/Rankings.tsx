import { useEffect, useState, type ReactNode } from 'react';
import { ArrowRight, Crown } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getRankings, knownRankings, type RankPlace, type TestRanking } from '../../api';
import { PageSkeleton } from '../../components/Loading';
import { countryName } from '../../lib/countries';
import { ordinal } from '../../lib/format';
import { t, tx } from '../../lib/i18n';

function topShare(place: RankPlace) {
  const share = place.rank / place.total * 100;
  return t('Top {0}%', share < 10 ? share.toFixed(2).replace(/\.?0+$/, '') : Math.round(share));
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
        {!place ? <small>{t('set country')}</small> : place.total >= 10 && <small>{t('{0} of {1}', topShare(place), place.total.toLocaleString())}</small>}
      </span>
    </span>
  );
}

/** Sets the speed test up for one kind of test, just before going there. */
export type TryTest = (mode: 'time' | 'words', target: number) => void;

const DEFEND = t('You’re number one. Defend it!');

function rankHint(test: TestRanking, countryLabel: string | null) {
  if (!test.world || test.best === null) return '';
  // Being first on a board with nobody else on it isn't a win yet, so say what would make it one.
  if (test.world.total === 1) return t('First on this board. Invite a friend to take you on.');
  const worldGap = gapTo(test.world, test.best);
  if (worldGap !== null) return t('+{0} WPM to pass the next typist', worldGap);
  const countryGap = gapTo(test.country, test.best);
  if (countryLabel && countryGap !== null) return t('World #1. +{0} WPM to climb in {1}', countryGap, countryLabel);
  return DEFEND;
}

/** True when the player holds first place on every board, so the page can say it once. */
function topOfEveryBoard(tests: TestRanking[]) {
  return tests.length > 0 && tests.every((test) => rankHint(test, null) === DEFEND && (!test.country || test.country.rank === 1));
}

/** One line per timed test. `onTry` adds the Play links that only make sense on your own page. */
export function RankCards({ tests: all, country, onTry }: { tests: TestRanking[]; country: string | null; onTry?: TryTest }) {
  const countryLabel = country ? countryName(country) : null;
  const own = Boolean(onTry);
  // Boards without a run yet are left out: "Not tried yet" further down names them.
  const tests = all.filter((test) => test.best !== null);
  if (!tests.length) return own ? <p className="pg-muted">{tx('Finish a 15, 30 or 60 second test to get on the board. {0}', <Link to="/" className="lobby-record-link" onClick={() => onTry?.('time', 30)}>{t('Take a 30 second test')} <ArrowRight size={14} /></Link>)}</p> : null;
  return (
    <div className="rk" role="table" aria-label={t('Leaderboard ranks')}>
      {tests.map((test) => {
        const hint = rankHint(test, countryLabel);
        return (
          <div className="rk-tile" role="row" key={test.seconds}>
            <span className="rk-top">
              <span className="rk-test" role="cell">{t('{0}s test', test.seconds)}</span>
              {own && <span role="cell"><Link to="/" className="rk-play" onClick={() => onTry?.('time', test.seconds)} aria-label={t('Play a {0} second test', test.seconds)}>{t('Play')} <ArrowRight size={13} /></Link></span>}
            </span>
            <span className="rk-best" role="cell">{tx('{0} wpm', <strong>{Math.round(test.best ?? 0)}</strong>)}</span>
            <span className="rk-places">
              <RankStat label={t('World')} place={test.world} />
              <RankStat label={countryLabel ?? t('Country')} place={test.country} />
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
        <h2 id="pg-ranks-title">{tx('All-time leaderboards{0}', tests && topOfEveryBoard(tests) && <span className="rk-crowned"><Crown size={13} aria-hidden="true" />{t('#1 on every board')}</span>)}</h2>
        <Link to="/leaderboard" className="lobby-record-link">{t('Full leaderboard')} <ArrowRight size={14} /></Link>
      </div>
      {tests === null ? <PageSkeleton shape="rows" label={t('Loading your rankings')} /> : <RankCards tests={tests} country={country} onTry={onTry} />}
    </section>
  );
}
