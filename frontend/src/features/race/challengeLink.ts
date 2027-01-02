import { createChallenge } from '../../api';

/** Turns a run into a link that lets a friend race it. */
export async function createChallengeLink(token: string, run: Parameters<typeof createChallenge>[1]) {
  const { challenge } = await createChallenge(token, run);
  return `${window.location.origin}/challenge/${challenge.code}`;
}
