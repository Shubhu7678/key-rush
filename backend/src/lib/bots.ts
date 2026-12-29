/** Races a player has to have finished before the bots stop going easy on them. */
export const GENTLE_RACES = 3;

// Assumed for someone with no runs yet: slow enough that almost anyone gets ahead.
const NEW_TYPIST_WPM = 22;
const MIN_BOT_WPM = 10;

// How fast each bot is beside the player. New racers can beat all three; later one is a little faster.
const GENTLE = [0.5, 0.65, 0.8];
const EVEN = [0.8, 0.93, 1.08];

/** The speeds of the three bots for a player who types at `pace` (0 when unknown). */
export function botSpeeds(pace: number, gentle: boolean, random: () => number = Math.random) {
  // Nothing known about an old hand, or about an old version of the site: the former range.
  if (!pace && !gentle) return [0, 1, 2].map(() => 27 + Math.floor(random() * 28));
  const speeds = (gentle ? GENTLE : EVEN).map((share) => Math.max(MIN_BOT_WPM, Math.round((pace || NEW_TYPIST_WPM) * share * (0.95 + random() * 0.1))));
  // Shuffled, so the same name is not always the fast one.
  for (let index = speeds.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [speeds[index], speeds[swap]] = [speeds[swap], speeds[index]];
  }
  return speeds;
}
