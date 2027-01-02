import type { AdminOverview } from '../../api';
import { clientId } from '../../hooks/usePresence';
import { plural } from '../../lib/format';
import { number, pageName, place } from './adminText';

/** The four characters this browser shows as, so the admin can tell their own tab from a visitor's. */
function ownId() {
  try {
    return clientId().slice(0, 4);
  } catch {
    return '';
  }
}

export default function OnlineList({ online, limit = Infinity }: { online: AdminOverview['online']; limit?: number }) {
  if (!online.visitors) return null;
  const mine = ownId();
  const hidden = online.visitors.length - limit;
  return (
    <section className="pg-card" aria-label="Who is online">
      <div className="pg-card-head"><h2>Who’s online</h2><span title="One row per browser">Updates every 30 seconds</span></div>
      {online.visitors.length === 0 ? <p className="pg-muted">Nobody right now.</p> : (
        <ul className="ad-online">
          {online.visitors.slice(0, limit).map((visitor) => (
            <li key={`${visitor.id}-${visitor.since}`}>
              <span className="ad-online-who"><i className="ad-live" aria-hidden="true" /><b>{visitor.name ?? `Guest ${visitor.id}`}</b>{visitor.id === mine && <small>This browser</small>}</span>
              <span>{visitor.path && <>On <b>{pageName(visitor.path)}</b></>}</span>
              <span>{[place(visitor), [visitor.device, visitor.browser].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</span>
              <span>{!visitor.name && (visitor.games ? `${plural(visitor.games, 'game')}, best ${Math.round(visitor.bestWpm ?? 0)} wpm` : 'No games yet')}</span>
              <time dateTime={visitor.since ?? undefined}>{visitor.since && `Since ${new Date(visitor.since).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`}</time>
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && <p className="ad-more">And {number(hidden)} more</p>}
    </section>
  );
}
