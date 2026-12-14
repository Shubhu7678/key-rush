/** [elapsed ms since the run started, characters typed] */
export type Sample = [number, number];

const MAX_SAMPLES = 300;

export function addSample(samples: Sample[], elapsedMs: number, chars: number) {
  const last = samples[samples.length - 1];
  if (last && last[1] === chars) return;
  samples.push([Math.max(0, Math.round(elapsedMs)), chars]);
}

function downsample(samples: Sample[]) {
  if (samples.length <= MAX_SAMPLES) return samples;
  const step = Math.ceil(samples.length / (MAX_SAMPLES - 1));
  const kept = samples.filter((_, index) => index % step === 0);
  if (kept[kept.length - 1] !== samples[samples.length - 1]) kept.push(samples[samples.length - 1]);
  return kept;
}

/**
 * Turns a finished run into something a friend can race: the text that was actually covered and a
 * recording that ends exactly when that text was done. A timed test usually stops mid-word, so the
 * text is cut back to the last whole word.
 */
export function buildChallengeRun(target: string, typedLength: number, samples: Sample[]) {
  let cut = Math.min(typedLength, target.length);
  if (cut < target.length) {
    const space = target.lastIndexOf(' ', cut);
    cut = space > 0 ? space : cut;
  }
  if (cut < 20) return null;
  const reachedAt = samples.find(([, chars]) => chars >= cut);
  if (!reachedAt) return null;
  const timeline: Sample[] = [[0, 0], ...samples.filter(([ms, chars]) => chars < cut && ms < reachedAt[0]), [reachedAt[0], cut]];
  return { passage: target.slice(0, cut), timeline: downsample(timeline) };
}

/** Where the recorded typist was after `elapsedMs`, interpolated between samples. */
export function ghostProgress(timeline: Sample[], elapsedMs: number) {
  if (!timeline.length || elapsedMs <= 0) return 0;
  const last = timeline[timeline.length - 1];
  if (elapsedMs >= last[0]) return last[1];
  for (let index = 1; index < timeline.length; index += 1) {
    const [toMs, toChars] = timeline[index];
    if (elapsedMs <= toMs) {
      const [fromMs, fromChars] = timeline[index - 1];
      const share = toMs === fromMs ? 1 : (elapsedMs - fromMs) / (toMs - fromMs);
      return fromChars + (toChars - fromChars) * share;
    }
  }
  return last[1];
}
