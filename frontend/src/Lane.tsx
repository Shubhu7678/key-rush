import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import type { LeaderboardRow } from './api';
import { countryFlag, countryName } from './countries';

/** Today's board has no dates: every run on it is from today. */
type LaneRow = Omit<LeaderboardRow, 'at'> & { at?: string };

const shortDate = (at: string) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const initial = (name: string) => name.trim().charAt(0).toUpperCase();

/** One lane: the bar is as long as the speed, measured against the fastest on the board. */
export default function Lane({ row, top, order, of, showFlag }: { row: LaneRow; top: number; order: number; /** How many there are, when not all are drawn. */ of?: number; showFlag: boolean }) {
  return (
    <li data-row aria-posinset={of && row.rank} aria-setsize={of} className={row.isYou ? 'lbt-mine' : ''} style={{ '--share': Math.min(1, row.wpm / top), '--order': Math.min(order, 12) } as CSSProperties}>
      <span className="lbt-rank">{row.rank}</span>
      <span className="lbt-who">
        <span className="lbt-face" aria-hidden="true">{initial(row.name)}</span>
        <span className="lbt-name">
          {showFlag && row.country && <span title={countryName(row.country)}>{countryFlag(row.country)}</span>}
          {row.username ? <Link to={`/u/${row.username}`} title={row.name}>{row.name}</Link> : <span className="lbt-text" title={row.name}>{row.name}</span>}
          {row.isYou && <small>You</small>}
        </span>
      </span>
      <span className="lbt-lane">
        <i className="lbt-bar" aria-hidden="true" />
        <span className="lbt-num"><strong>{Math.round(row.wpm)}</strong> wpm</span>
      </span>
      <span className="lbt-num lbt-extra" title="Accuracy">{Math.round(row.accuracy)}%<span className="visually-hidden"> accuracy</span></span>
      {row.at && <span className="lbt-num lbt-extra">{shortDate(row.at)}</span>}
    </li>
  );
}
