import type { AdminOverview } from '../../api';
import { clientId } from '../../hooks/usePresence';
import { plural } from '../../lib/format';
import { number, pageName, place } from './adminText';
import { LOCALE, t, tx } from '../../lib/i18n';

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
    <section className="pg-card" aria-label={t('Who is online')}>
      <div className="pg-card-head"><h2>{t('Who’s online')}</h2><span title={t('One row per browser')}>{t('Updates every 30 seconds')}</span></div>
      {online.visitors.length === 0 ? <p className="pg-muted">{t('Nobody right now.')}</p> : (
        <ul className="ad-online">
          {online.visitors.slice(0, limit).map((visitor) => (
            <li key={`${visitor.id}-${visitor.since}`}>
              <span className="ad-online-who"><i className="ad-live" aria-hidden="true" /><b>{visitor.name ?? t('Guest {0}', visitor.id)}</b>{visitor.id === mine && <small>{t('This browser')}</small>}</span>
              <span>{visitor.path && <>{tx('On {0}', <b>{pageName(visitor.path)}</b>)}</>}</span>
              <span>{[place(visitor), [visitor.device, visitor.browser].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</span>
              <span>{!visitor.name && (visitor.games ? t('{0}, best {1} wpm', plural(visitor.games, 'game'), Math.round(visitor.bestWpm ?? 0)) : t('No games yet'))}</span>
              <time dateTime={visitor.since ?? undefined}>{visitor.since && t('Since {0}', new Date(visitor.since).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' }))}</time>
            </li>
          ))}
        </ul>
      )}
      {hidden > 0 && <p className="ad-more">{t('And {0} more', number(hidden))}</p>}
    </section>
  );
}
