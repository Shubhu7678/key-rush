import type { CertificateData } from '../../api';
import { EXAMS } from './exam';

/** In English, as the certificate itself is, whatever language the app is in: it is made to be shown to others. */
export const testName = ({ lessonId, seconds }: Pick<CertificateData, 'lessonId' | 'seconds'>) => {
  const exam = EXAMS.find((item) => item.id === lessonId);
  const minutes = seconds / 60;
  return exam ? `${exam.name}, ${minutes} minute practice` : `${minutes} minute typing test`;
};
export const longDate = (value: string) => new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

const WIDTH = 1600;
const HEIGHT = 1130;
const INK = '#18181b';
const SOFT = '#63636e';
const GOLD = '#f5b800';

/** A sheet of paper in landscape: white with one gold edge, so it also prints well. */
export async function drawCertificate(data: CertificateData): Promise<Blob> {
  await document.fonts?.ready;
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is not available');
  const font = (weight: number, size: number) => `${weight} ${size}px Inter, system-ui, -apple-system, sans-serif`;
  const write = (text: string, x: number, y: number, style: string, color = INK) => { context.font = style; context.fillStyle = color; context.fillText(text, x, y); };
  const left = 150;
  const right = WIDTH - 120;

  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = GOLD;
  context.fillRect(0, 0, 28, HEIGHT);

  context.beginPath();
  context.roundRect(left, 104, 56, 56, 15);
  context.fill();
  context.fillStyle = INK;
  context.beginPath();
  for (const [index, [x, y]] of [[33, 11], [15, 32], [28, 32], [23, 46], [42, 24], [29, 24]].entries()) context[index ? 'lineTo' : 'moveTo'](left + x, 104 + y);
  context.closePath();
  context.fill();
  write('KeyRush', left + 74, 144, font(700, 34));

  write('Certificate of typing speed', left, 292, font(500, 34), SOFT);
  // A long name gets smaller letters, never a second line.
  let size = 100;
  context.font = font(700, size);
  while (context.measureText(data.name).width > right - left && size > 40) context.font = font(700, size -= 4);
  write(data.name, left - 4, 404, font(700, size));
  write(`typed the ${testName(data)} on ${longDate(data.playedAt)}`, left, 474, font(400, 32), SOFT);

  context.fillStyle = '#e4e4e7';
  context.fillRect(left, 550, right - left, 2);
  const figures: Array<[string, string, string]> = [['Speed', String(Math.round(data.wpm)), 'words per minute'], ['Accuracy', `${Math.floor(data.accuracy)}%`, data.lessonId.startsWith('exam-') ? 'of words correct' : 'of letters correct']];
  figures.forEach(([label, value, unit], index) => {
    const x = left + index * 640;
    write(label, x, 630, font(500, 30), SOFT);
    write(value, x - 6, 790, font(700, 160));
    write(unit, x, 846, font(400, 30), SOFT);
  });
  context.fillStyle = '#e4e4e7';
  context.fillRect(left, 916, right - left, 2);
  write('Check this certificate at', left, 986, font(400, 26), SOFT);
  write(`${window.location.host}/certificate/${data.code}`, left, 1026, font(600, 28));
  if (data.lessonId.startsWith('exam-')) {
    context.textAlign = 'right';
    write('Practice result, not issued by the exam board', right, 1026, font(400, 24), SOFT);
    context.textAlign = 'left';
  }
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create image'))), 'image/png'));
}
