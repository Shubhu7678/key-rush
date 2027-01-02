import type { AdminOverview } from '../../api';
import Bars from './Bars';
import { percent } from './adminText';
import { countryRows, funnelRows, modeRows } from './barRows';

const SPEED_BOUNDS = [0, 20, 30, 40, 50, 60, 70, 80, 100];

/** The second tab: who the players are and what they do. */
export default function AdminInsights({ data }: { data: AdminOverview }) {
  const { challenges } = data;
  return (
    <div className="ad-grid">
      <Bars title="Do people stick?" note="share of sign-ups" rows={funnelRows(data)} />
      <Bars title="What they play" rows={modeRows(data)} />
      <Bars title="Countries" rows={countryRows(data).slice(0, 8)} />
      <Bars title="Best speed per user" note="users by WPM" rows={SPEED_BOUNDS.map((from, index) => ({
        label: index === SPEED_BOUNDS.length - 1 ? `${from}+` : `${from}–${SPEED_BOUNDS[index + 1] - 1}`,
        value: data.speeds.find((item) => item.from === from)?.count ?? 0,
      }))} />
      <Bars title="How they sign in" rows={data.providers.map((item) => ({ label: item.label, value: item.count, detail: `${percent(item.count, data.users.total)}%` }))} />
      <Bars title="Challenge links" note="sharing" rows={[{ label: 'Created', value: challenges.created }, { label: 'Times played', value: challenges.plays }, { label: 'Challenger beaten', value: challenges.beaten }]} />
    </div>
  );
}
