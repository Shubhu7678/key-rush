import type { AdminOverview } from '../../api';
import { countryFlag, countryName } from '../../lib/countries';
import { MODE_NAMES, percent } from './adminText';

/** How far people get, as a share of everyone who signed up. */
export function funnelRows({ funnel }: AdminOverview) {
  const step = (label: string, value: number) => ({ label, value, detail: `${percent(value, funnel.signedUp)}%` });
  return [step('Signed up', funnel.signedUp), step('Finished 1 run', funnel.playedOnce), step('Finished 5 runs', funnel.playedFive), step('Returned later', funnel.cameBack)];
}

export const modeRows = ({ modes, runs }: AdminOverview) => modes.map((mode) => ({
  label: MODE_NAMES[mode.label] ?? mode.label, value: mode.count, detail: `${percent(mode.count, runs.total)}%`,
}));

export const countryRows = ({ countries, users }: AdminOverview) => countries.map(({ code, count }) => ({
  label: code ? `${countryFlag(code)} ${countryName(code)}` : 'Unknown', value: count, detail: `${percent(count, users.total)}%`,
}));
