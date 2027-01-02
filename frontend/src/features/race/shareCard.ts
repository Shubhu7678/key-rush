import { countryFlag } from '../../lib/countries';

export interface ShareCardData {
  name: string;
  country: string | null;
  wpm: number;
  accuracy: number;
  label: string;
  rankLine: string | null;
  link: string;
}

const WIDTH = 1200;
const HEIGHT = 630;

/** Draws the result as a 1200×630 image (the size link previews and most feeds use). */
export async function drawShareCard(data: ShareCardData): Promise<Blob> {
  await document.fonts?.ready;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is not available');
  const font = (weight: number, size: number) => `${weight} ${size}px Inter, system-ui, -apple-system, sans-serif`;

  context.fillStyle = '#0d0d10';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  const glow = context.createRadialGradient(0, 0, 0, 0, 0, 900);
  glow.addColorStop(0, 'rgba(245, 197, 66, 0.22)');
  glow.addColorStop(1, 'rgba(245, 197, 66, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, WIDTH, HEIGHT);

  // brand
  context.fillStyle = '#f5c542';
  context.beginPath();
  context.roundRect(72, 64, 52, 52, 14);
  context.fill();
  context.fillStyle = '#121214';
  context.beginPath();
  context.moveTo(103, 74); context.lineTo(86, 94); context.lineTo(98, 94); context.lineTo(93, 107); context.lineTo(111, 86); context.lineTo(99, 86);
  context.closePath();
  context.fill();
  context.fillStyle = '#f2f2f4';
  context.font = font(700, 30);
  context.fillText('KeyRush', 140, 101);

  context.fillStyle = '#9b9ba5';
  context.font = font(500, 28);
  context.textAlign = 'right';
  context.fillText(data.label, WIDTH - 72, 101);
  context.textAlign = 'left';

  // the number
  context.fillStyle = '#f5c542';
  context.font = font(800, 210);
  const wpmText = String(Math.round(data.wpm));
  context.fillText(wpmText, 64, 360);
  const wpmWidth = context.measureText(wpmText).width;
  context.fillStyle = '#f2f2f4';
  context.font = font(700, 54);
  context.fillText('WPM', 64 + wpmWidth + 22, 300);
  context.fillStyle = '#9b9ba5';
  context.font = font(500, 34);
  context.fillText(`${Math.round(data.accuracy)}% accuracy`, 64 + wpmWidth + 22, 356);

  if (data.rankLine) {
    context.font = font(650, 32);
    const width = context.measureText(data.rankLine).width + 48;
    context.fillStyle = 'rgba(245, 197, 66, 0.14)';
    context.beginPath();
    context.roundRect(72, 400, width, 58, 29);
    context.fill();
    context.fillStyle = '#f5c542';
    context.fillText(data.rankLine, 96, 440);
  }

  // footer
  context.fillStyle = '#26262b';
  context.fillRect(72, 510, WIDTH - 144, 2);
  context.fillStyle = '#f2f2f4';
  context.font = font(650, 32);
  context.fillText(`${data.country ? `${countryFlag(data.country)}  ` : ''}${data.name}`, 72, 572);
  context.fillStyle = '#9b9ba5';
  context.font = font(500, 28);
  context.textAlign = 'right';
  context.fillText(`Can you beat me?  ${data.link.replace(/^https?:\/\//, '')}`, WIDTH - 72, 572);
  context.textAlign = 'left';

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create image'))), 'image/png'));
}
