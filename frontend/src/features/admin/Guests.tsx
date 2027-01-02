import type { AdminOverview } from '../../api';
import OnlineList from './OnlineList';
import { MODE_NAMES, number, place } from './adminText';
import { timeAgo } from './visits';
import { t, tx } from '../../lib/i18n';

function guestMode(run: NonNullable<AdminOverview['guests']>['recent'][number]) {
  if (run.mode === 'time') return t('{0}s test', run.timeLimitSeconds);
  if (run.mode === 'words') return t('{0} word test', run.wordCount);
  if (run.mode === 'race') return t('Race');
  if (run.mode === 'lesson') return t('Lesson');
  return MODE_NAMES[run.mode] ?? run.mode;
}

export default function Guests({ guests, online }: { guests: AdminOverview['guests']; online: AdminOverview['online'] }) {
  if (!guests) return <p className="pg-muted">{t('Restart the backend to start collecting guest games.')}</p>;
  const here = new Set(online.visitors?.filter((visitor) => !visitor.name).map((visitor) => visitor.id));
  return (
    <>
      <dl className="ad-strip ad-strip-top">
        <div><dt>{t('Guest games')}</dt><dd>{number(guests.runs)}</dd></div>
        <div><dt>{t('Today')}</dt><dd>{number(guests.today)}</dd></div>
        <div><dt>{t('Guest browsers')}</dt><dd>{number(guests.players)}</dd></div>
        <div><dt>{t('Average speed')}</dt><dd>{guests.averageWpm}<small>{t('wpm')}</small></dd></div>
      </dl>
      <OnlineList online={online} />
      <section className="pg-card" aria-label={t('Latest guest games')}>
        <div className="pg-card-head"><h2>{t('Latest guest games')}</h2><span>{t('Newest 50, kept for 90 days')}</span></div>
        <div className="ad-table-wrap">
          <table className="lb-table ad-guest-table">
            <thead><tr><th>{t('Guest')}</th><th>{t('Game')}</th><th>{t('Speed')}</th><th>{t('Accuracy')}</th><th>{t('Played')}</th></tr></thead>
            <tbody>
              {guests.recent.map((run) => (
                <tr key={run.id}>
                  <td>{tx('Guest {0}{1}{2}', run.guest, here.has(run.guest) && <i className="ad-live ad-live-row" role="img" aria-label={t('online now')} title={t('Online now')} />, (place(run) || run.device) && <small className="ad-from">{[place(run), run.device].filter(Boolean).join(' · ')}</small>)}</td>
                  <td>{guestMode(run)}</td>
                  <td>{Math.round(run.wpm)}</td>
                  <td>{Math.round(run.accuracy)}%</td>
                  <td><time dateTime={run.at}>{timeAgo(run.at)}</time></td>
                </tr>
              ))}
              {guests.recent.length === 0 && <tr><td colSpan={5}>{t('No guest games yet.')}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
