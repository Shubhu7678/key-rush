/** Key clicks and an error tone, made in the browser so there are no audio files to load. Off until switched on. */
const KEY = 'keyrush-sound';

export const soundOn = () => localStorage.getItem(KEY) === 'on';
export const setSound = (on: boolean) => localStorage.setItem(KEY, on ? 'on' : 'off');

let context: AudioContext | null = null;

function blip(type: OscillatorType, from: number, to: number, volume: number, seconds: number) {
  if (typeof AudioContext === 'undefined') return;
  context ??= new AudioContext();
  // Browsers start audio paused until a key or click, which is what brought us here.
  if (context.state === 'suspended') void context.resume();
  const now = context.currentTime;
  const tone = context.createOscillator();
  const level = context.createGain();
  tone.type = type;
  tone.frequency.setValueAtTime(from, now);
  tone.frequency.exponentialRampToValueAtTime(to, now + seconds);
  level.gain.setValueAtTime(volume, now);
  level.gain.exponentialRampToValueAtTime(0.001, now + seconds);
  tone.connect(level).connect(context.destination);
  tone.start(now);
  tone.stop(now + seconds);
}

/** True when the newest character typed is not the one asked for. */
export const isMiss = (target: string, before: string, after: string) =>
  after.length > before.length && after[after.length - 1] !== target[after.length - 1];

export function keySound(target: string, before: string, after: string) {
  if (before === after || !soundOn()) return;
  if (isMiss(target, before, after)) blip('square', 180, 120, 0.06, 0.12);
  else blip('triangle', 1500, 500, 0.08, 0.035);
}
