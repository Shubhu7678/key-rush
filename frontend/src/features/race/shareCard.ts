import { countryFlag } from '../../lib/countries';
import { t } from '../../lib/i18n';

export interface ShareCardData {
  name: string;
  country: string | null;
  wpm: number;
  /** null when it is not known for this run. */
  accuracy: number | null;
  label: string;
  rankLine: string | null;
}

export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 876;
const EDGE = 64;
const GOLD = '#f5c542';
const INK = '#f5f5f6';
const SOFT = '#9b9ba5';
const DARK = '#121214';

const font = (weight: number, size: number) => `${weight} ${size}px Inter, system-ui, -apple-system, sans-serif`;

function box(context: CanvasRenderingContext2D, color: string, x: number, y: number, width: number, height: number, radius: number) {
  context.fillStyle = color;
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
  context.fill();
}

/** A keyboard key seen from above: its side, and the top that is pressed. */
function drawKey(context: CanvasRenderingContext2D, text: string, x: number, bottom: number, key: { width: number; height: number; size: number; side: string; top: string; ink: string }) {
  const { width, height, size } = key;
  const y = bottom - height;
  const rim = Math.round(width * 0.045);
  const lip = Math.round(height * 0.115);
  box(context, key.side, x, y, width, height, width * 0.17);
  box(context, key.top, x + rim, y + rim, width - rim * 2, height - rim - lip, width * 0.13);
  context.fillStyle = key.ink;
  context.font = font(700, size);
  context.textAlign = 'center';
  // Centred on the letters themselves, as digits sit higher than the middle of their line.
  const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = context.measureText(text);
  context.fillText(text, x + width / 2, y + rim + (height - rim - lip) / 2 + (up - down) / 2);
  context.textAlign = 'left';
}

/** Cuts a text that is too long for its place. */
function fit(context: CanvasRenderingContext2D, text: string, width: number) {
  if (context.measureText(text).width <= width) return text;
  let letters = Array.from(text);
  while (letters.length > 1 && context.measureText(`${letters.join('')}…`).width > width) letters = letters.slice(0, -1);
  return `${letters.join('').trimEnd()}…`;
}

/** Draws the result as an image, with the speed on the keys of a keyboard. */
export async function drawShareCard(data: ShareCardData): Promise<Blob> {
  await document.fonts?.ready;
  const canvas = document.createElement('canvas');
  canvas.width = CARD_WIDTH;
  canvas.height = CARD_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is not available');

  context.fillStyle = '#0b0b0d';
  context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

  // brand
  box(context, GOLD, EDGE, 60, 64, 64, 18);
  context.fillStyle = DARK;
  context.beginPath();
  context.moveTo(102, 72); context.lineTo(81, 97); context.lineTo(96, 97); context.lineTo(90, 113); context.lineTo(112, 87); context.lineTo(97, 87);
  context.closePath();
  context.fill();
  context.fillStyle = INK;
  context.font = font(650, 40);
  context.fillText('KeyRush', 146, 106);

  context.fillStyle = SOFT;
  context.font = font(500, 34);
  context.textAlign = 'right';
  context.fillText(fit(context, data.label, 720), CARD_WIDTH - EDGE, 104);
  context.textAlign = 'left';

  // the speed, a key for each digit and the last one in gold
  const digits = Array.from(String(Math.round(data.wpm)));
  const gap = 30;
  const big = { width: 262, height: 300, size: 178, side: '#1f1f23', top: '#2e2e34', ink: INK };
  const small = { width: 206, height: 162, size: 46, side: '#1f1f23', top: '#2e2e34', ink: '#b9b9c0' };
  const bottom = data.rankLine ? 560 : 588;
  let x = (CARD_WIDTH - digits.length * (big.width + gap) - small.width) / 2;
  digits.forEach((digit, index) => {
    drawKey(context, digit, x, bottom, index === digits.length - 1 ? { ...big, side: '#b98f22', top: GOLD, ink: DARK } : big);
    x += big.width + gap;
  });
  drawKey(context, 'WPM', x, bottom, small);

  if (data.rankLine) {
    context.fillStyle = GOLD;
    context.font = font(600, 38);
    context.textAlign = 'center';
    context.fillText(fit(context, data.rankLine, CARD_WIDTH - EDGE * 2), CARD_WIDTH / 2, 668);
    context.textAlign = 'left';
  }

  // who, and how accurately
  const accuracy = data.accuracy === null ? '' : t('{0}% accuracy', Math.round(data.accuracy));
  context.fillStyle = SOFT;
  context.font = font(500, 34);
  const accuracyWidth = context.measureText(accuracy).width;
  context.fillText(accuracy, CARD_WIDTH - EDGE - accuracyWidth, 798);
  context.fillStyle = INK;
  context.font = font(600, 40);
  context.fillText(fit(context, `${data.country ? `${countryFlag(data.country)}  ` : ''}${data.name}`, CARD_WIDTH - EDGE * 2 - accuracyWidth - 48), EDGE, 800);

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create image'))), 'image/png'));
}
