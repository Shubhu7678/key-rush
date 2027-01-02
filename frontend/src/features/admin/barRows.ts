import type { AdminOverview } from '../../api';
import { countryFlag, countryName } from '../../lib/countries';
import { MODE_NAMES, percent } from './adminText';
import { t } from '../../lib/i18n';

/** How far people get, as a share of everyone who signed up. */
export function funnelRows({ funnel }: AdminOverview) {
  const step = (label: string, value: number) => ({ label, value, detail: `${percent(value, funnel.signedUp)}%` });
  return [step(t('Signed up'), funnel.signedUp), step(t('Finished 1 run'), funnel.playedOnce), step(t('Finished 5 runs'), funnel.playedFive), step(t('Returned later'), funnel.cameBack)];
}

export const modeRows = ({ modes, runs }: AdminOverview) => modes.map((mode) => ({
  label: MODE_NAMES[mode.label] ?? mode.label, value: mode.count, detail: `${percent(mode.count, runs.total)}%`,
}));

export const countryRows = ({ countries, users }: AdminOverview) => countries.map(({ code, count }) => ({
  label: code ? `${countryFlag(code)} ${countryName(code)}` : t('Unknown'), value: count, detail: `${percent(count, users.total)}%`,
}));
