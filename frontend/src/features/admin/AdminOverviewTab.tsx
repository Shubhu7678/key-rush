import type { AdminOverview } from '../../api';
import { plural } from '../../lib/format';
import Bars from './Bars';
import OnlineList from './OnlineList';
import TrendChart from './TrendChart';
import { RecentPeople } from './VisitList';
import { average, number } from './adminText';
import { countryRows, funnelRows, modeRows } from './barRows';
import { t } from '../../lib/i18n';

function Stat({ label, value, note, live }: { label: string; value: string; note: string; live?: boolean }) {
  return (
    <div>
      <dt>{live && <i className="ad-live" aria-hidden="true" />}{label}</dt>
      <dd>{value}</dd>
      <small>{note}</small>
    </div>
  );
}

/** The first tab: how today is going, who is here, and everything since the start. */
export default function AdminOverviewTab({ data, me }: { data: AdminOverview; me: string }) {
  const { users, runs, challenges, daily } = data;
  // What a normal day looks like: the seven full days before today.
  const usual = daily.slice(-8, -1);
  return (
    <>
      <dl className="ad-now" aria-label={t('Right now')}>
        <Stat live label={t('Online now')} value={number(data.online.total)} note={t('{0} signed in, {1}', number(data.online.signedIn), plural(data.online.guests, 'guest'))} />
        <Stat label={t('Players today')} value={number(users.activeToday)} note={t('About {0} on a usual day', number(average(usual.map((day) => day.activeUsers))))} />
        <Stat label={t('Runs today')} value={number(runs.today)} note={t('About {0} on a usual day{1}', number(average(usual.map((day) => day.runs))), data.guests?.today ? t(', {0} more by guests', number(data.guests.today)) : '')} />
        <Stat label={t('New this week')} value={number(users.newWeek)} note={t('{0} in total', plural(users.total, 'user'))} />
      </dl>

      <div className="ad-split">
        <TrendChart daily={daily} />
        <RecentPeople logs={data.logs} me={me} />
      </div>

      <OnlineList online={data.online} limit={8} />

      <section className="pg-card" aria-label={t('All time')}>
        <div className="pg-card-head"><h2>{t('All time')}</h2></div>
        <dl className="ad-strip">
          <div><dt>{t('Runs')}</dt><dd>{number(runs.total)}</dd></div>
          <div><dt>{t('Time typed')}</dt><dd>{(runs.seconds / 3600).toFixed(1)}<small>{t('hours')}</small></dd></div>
          <div><dt>{t('Average speed')}</dt><dd>{runs.averageWpm}<small>{t('wpm')}</small></dd></div>
          <div><dt>{t('Accuracy')}</dt><dd>{runs.averageAccuracy}%</dd></div>
          <div><dt>{t('Races')}</dt><dd>{number(runs.races)}</dd></div>
          <div><dt>{t('Challenge links')}</dt><dd>{number(challenges.created)}<small>{plural(challenges.plays, 'play')}</small></dd></div>
          <div><dt>{t('Active in 7 days')}</dt><dd>{number(users.activeWeek)}<small>{t('of {0}', number(users.total))}</small></dd></div>
          <div><dt>{t('Active in 30 days')}</dt><dd>{number(users.activeMonth)}<small>{t('of {0}', number(users.total))}</small></dd></div>
        </dl>
      </section>

      <div className="ad-grid ad-grid-three">
        <Bars title={t('Do people stick?')} note={t('of sign-ups')} rows={funnelRows(data)} />
        <Bars title={t('What they play')} rows={modeRows(data).slice(0, 4)} />
        <Bars title={t('Top countries')} rows={countryRows(data).slice(0, 4)} />
      </div>
    </>
  );
}
