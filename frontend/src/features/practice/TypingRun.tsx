import { useEffect, useRef, useState, type FormEvent } from 'react';
import PassageText from '../../components/PassageText';
import TypingInput from '../../components/TypingInput';
import { useBusy } from '../../lib/busy';
import { readTyped } from '../../lib/hindi';
import { calculateMetrics, type TypingMetrics } from '../../lib/metrics';
import { keySound } from '../../lib/sound';
import { addSample, type Sample } from './recording';
import { t } from '../../lib/i18n';

export interface RunResult {
  typed: string;
  metrics: TypingMetrics;
  seconds: number;
  samples: Sample[];
}

/**
 * One focused typing attempt. The clock starts on the first key, and the run ends when the passage is
 * finished or, if `limitSeconds` is given, when time runs out.
 */
export default function TypingRun({ passage, limitSeconds, onFinish }: { passage: string; limitSeconds?: number; onFinish: (result: RunResult) => void }) {
  const [typed, setTyped] = useState('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const input = useRef<HTMLTextAreaElement>(null);
  const samples = useRef<Sample[]>([]);
  const typedRef = useRef('');
  const done = useRef(false);
  useBusy(startedAt === null ? null : 'test');
  const elapsed = startedAt === null ? 0 : Math.max(0, now - startedAt) / 1000;
  const metrics = calculateMetrics(passage, typed, Math.max(1, elapsed));

  function finish(endedAt: number, start: number) {
    if (done.current) return;
    done.current = true;
    const seconds = Math.max(1, Math.round((endedAt - start) / 1000));
    const text = typedRef.current;
    onFinish({ typed: text, metrics: calculateMetrics(passage, text, seconds), seconds, samples: samples.current });
  }

  useEffect(() => { input.current?.focus({ preventScroll: true }); }, []);

  useEffect(() => {
    if (startedAt === null) return;
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (limitSeconds && time - startedAt >= limitSeconds * 1000) finish(startedAt + limitSeconds * 1000, startedAt);
    }, 100);
    return () => window.clearInterval(timer);
  });

  function handleTyping(event: FormEvent<HTMLTextAreaElement>) {
    if (done.current) return;
    const next = readTyped(passage, event.currentTarget.value).slice(0, passage.length);
    const time = Date.now();
    const start = startedAt ?? time;
    if (startedAt === null) { setStartedAt(time); setNow(time); }
    keySound(passage, typedRef.current, next);
    typedRef.current = next;
    setTyped(next);
    addSample(samples.current, time - start, next.length);
    if (next.length >= passage.length) finish(time, start);
  }

  return (
    <div className="run-box" onClick={() => input.current?.focus()}>
      <dl className="run-live">
        <div><dt>{limitSeconds ? t('Time left') : t('Time')}</dt><dd>{t('{0}s', limitSeconds ? Math.max(0, Math.ceil(limitSeconds - elapsed)) : Math.floor(elapsed))}</dd></div>
        <div><dt>{t('Speed')}</dt><dd>{Math.round(metrics.wpm)} <small>{t('WPM')}</small></dd></div>
        <div><dt>{t('Accuracy')}</dt><dd>{metrics.accuracy}%</dd></div>
      </dl>
      <div className="race-prompt">
        <PassageText passage={passage} typed={typed} showNext />
      </div>
      <TypingInput ref={input} value={typed} onChange={handleTyping} aria-label={t('Type the text shown above')} />
      {startedAt === null && <p className="run-hint">{t('The clock starts when you type the first letter.')}</p>}
    </div>
  );
}
