import type { AdminOverview } from '../../api';
import Bars from './Bars';
import { percent } from './adminText';
import { countryRows, funnelRows, modeRows } from './barRows';
import { t } from '../../lib/i18n';

const SPEED_BOUNDS = [0, 20, 30, 40, 50, 60, 70, 80, 100];

/** The second tab: who the players are and what they do. */
export default function AdminInsights({ data }: { data: AdminOverview }) {
  const { challenges } = data;
  return (
    <div className="ad-grid">
      <Bars title={t('Do people stick?')} note={t('share of sign-ups')} rows={funnelRows(data)} />
      <Bars title={t('What they play')} rows={modeRows(data)} />
      <Bars title={t('Countries')} rows={countryRows(data).slice(0, 8)} />
      <Bars title={t('Best speed per user')} note={t('users by WPM')} rows={SPEED_BOUNDS.map((from, index) => ({
        label: index === SPEED_BOUNDS.length - 1 ? `${from}+` : `${from}–${SPEED_BOUNDS[index + 1] - 1}`,
        value: data.speeds.find((item) => item.from === from)?.count ?? 0,
      }))} />
      <Bars title={t('How they sign in')} rows={data.providers.map((item) => ({ label: item.label, value: item.count, detail: `${percent(item.count, data.users.total)}%` }))} />
      <Bars title={t('Challenge links')} note={t('sharing')} rows={[{ label: t('Created'), value: challenges.created }, { label: t('Times played'), value: challenges.plays }, { label: t('Challenger beaten'), value: challenges.beaten }]} />
    </div>
  );
}
