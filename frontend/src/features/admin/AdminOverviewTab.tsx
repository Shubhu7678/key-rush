import type { AdminOverview } from '../../api';
import { plural } from '../../lib/format';
import Bars from './Bars';
import OnlineList from './OnlineList';
import TrendChart from './TrendChart';
import { RecentVisits } from './VisitList';
import { average, number } from './adminText';
import { countryRows, funnelRows, modeRows } from './barRows';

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
      <dl className="ad-now" aria-label="Right now">
        <Stat live label="Online now" value={number(data.online.total)} note={`${number(data.online.signedIn)} signed in, ${plural(data.online.guests, 'guest')}`} />
        <Stat label="Players today" value={number(users.activeToday)} note={`About ${number(average(usual.map((day) => day.activeUsers)))} on a usual day`} />
        <Stat label="Runs today" value={number(runs.today)} note={`About ${number(average(usual.map((day) => day.runs)))} on a usual day${data.guests?.today ? `, ${number(data.guests.today)} more by guests` : ''}`} />
        <Stat label="New this week" value={number(users.newWeek)} note={`${plural(users.total, 'user')} in total`} />
      </dl>

      <div className="ad-split">
        <TrendChart daily={daily} />
        <RecentVisits logs={data.logs} me={me} />
      </div>

      <OnlineList online={data.online} limit={8} />

      <section className="pg-card" aria-label="All time">
        <div className="pg-card-head"><h2>All time</h2></div>
        <dl className="ad-strip">
          <div><dt>Runs</dt><dd>{number(runs.total)}</dd></div>
          <div><dt>Time typed</dt><dd>{(runs.seconds / 3600).toFixed(1)}<small>hours</small></dd></div>
          <div><dt>Average speed</dt><dd>{runs.averageWpm}<small>wpm</small></dd></div>
          <div><dt>Accuracy</dt><dd>{runs.averageAccuracy}%</dd></div>
          <div><dt>Races</dt><dd>{number(runs.races)}</dd></div>
          <div><dt>Challenge links</dt><dd>{number(challenges.created)}<small>{plural(challenges.plays, 'play')}</small></dd></div>
          <div><dt>Active in 7 days</dt><dd>{number(users.activeWeek)}<small>of {number(users.total)}</small></dd></div>
          <div><dt>Active in 30 days</dt><dd>{number(users.activeMonth)}<small>of {number(users.total)}</small></dd></div>
        </dl>
      </section>

      <div className="ad-grid ad-grid-three">
        <Bars title="Do people stick?" note="of sign-ups" rows={funnelRows(data)} />
        <Bars title="What they play" rows={modeRows(data).slice(0, 4)} />
        <Bars title="Top countries" rows={countryRows(data).slice(0, 4)} />
      </div>
    </>
  );
}
