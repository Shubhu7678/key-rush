import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ACTIVITY_LEVELS, buildActivityGrid, sumActivity, type ActivityCell, type ActivityDay } from './keyStats';
import { formatDuration } from './ProgressExtras';
import { localDay } from './typingTime';

/** What the grid points out: one day, one month ("2026-12"), or every day of one shade. */
type Pick = { day: string } | { month: string } | { level: number };

const WEEKDAYS = ['Sun', '', 'Tue', '', 'Thu', '', 'Sat'];
const STEPS: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 };
const at = (date: string) => new Date(`${date}T00:00:00.000Z`);
const say = (date: string, options: Intl.DateTimeFormatOptions) => at(date).toLocaleDateString(undefined, { ...options, timeZone: 'UTC' });
const count = (many: number, one: string) => `${many.toLocaleString()} ${many === 1 ? one : `${one}s`}`;
const same = (left: Pick | null, right: Pick) => JSON.stringify(left) === JSON.stringify(right);

/** What is known beyond the number of runs. Old days may miss their time or their best. */
function extras({ seconds, best }: { seconds: number | null; best: number | null }) {
  return [seconds ? `${formatDuration(seconds)} typed` : '', best ? `best timed test ${Math.round(best)} wpm` : ''].filter(Boolean);
}

/** A year of practice. Point at a day to see it; pick a day, a month or a shade to read its figures on the right. */
export default function ActivityMap({ days }: { days: ActivityDay[] }) {
  const today = localDay();
  const weeks = useMemo(() => buildActivityGrid(days, at(today)), [days, today]);
  const cells = useMemo(() => weeks.flat(), [weeks]);
  const [picked, setPicked] = useState<Pick | null>(null);
  // Pointing at a month or a shade shows it without picking it.
  const [pointed, setPointed] = useState<Pick | null>(null);
  const [tip, setTip] = useState<{ cell: ActivityCell; x: number; y: number } | null>(null);
  const [reached, setReached] = useState(today);
  const section = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);

  // On a phone the year is wider than the screen: start at today, not a year ago.
  useEffect(() => { if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth; }, []);

  const shown = pointed ?? picked;
  const belongs = (cell: ActivityCell) => !shown || 'day' in shown
    || ('month' in shown ? cell.date.startsWith(shown.month) : cell.level === shown.level);
  const toggle = (next: Pick) => setPicked((current) => (same(current, next) ? null : next));

  const summary = () => {
    if (!shown) {
      const { runs, active } = sumActivity(cells);
      return `${count(runs, 'run')} on ${count(active, 'day')} in the last year`;
    }
    if ('level' in shown) return `${ACTIVITY_LEVELS[shown.level]} a day: ${count(cells.filter(belongs).length, 'day')}`;
    const chosen = 'day' in shown ? cells.filter(({ date }) => date === shown.day) : cells.filter(belongs);
    const sum = sumActivity(chosen);
    const name = 'day' in shown ? say(shown.day, { weekday: 'short', day: 'numeric', month: 'short' }) : say(`${shown.month}-01`, { month: 'long', year: 'numeric' });
    if (!sum.runs) return `${name}: no runs`;
    return `${name}: ${[count(sum.runs, 'run') + ('month' in shown ? ` on ${count(sum.active, 'day')}` : ''), ...extras(sum)].join(', ')}`;
  };

  const point = (element: HTMLElement) => {
    const cell = cells.find(({ date }) => date === element.dataset.date);
    if (!cell || !section.current) return;
    const box = element.getBoundingClientRect();
    const frame = section.current.getBoundingClientRect();
    // Kept inside the section, so the first and last weeks don't push it off the page.
    const x = Math.max(115, Math.min(frame.width - 115, box.left + box.width / 2 - frame.left));
    setTip({ cell, x, y: box.top - frame.top });
  };
  const over = (event: PointerEvent) => {
    const day = (event.target as HTMLElement).closest<HTMLElement>('[data-date]');
    if (day && event.pointerType === 'mouse') point(day);
  };
  const move = (event: KeyboardEvent) => {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const next = cells[cells.findIndex(({ date }) => date === reached) + step];
    if (!next || next.date > today) return;
    setReached(next.date);
    section.current?.querySelector<HTMLElement>(`[data-date="${next.date}"]`)?.focus();
  };
  const preview = (next: Pick) => ({
    onPointerEnter: (event: PointerEvent) => { if (event.pointerType === 'mouse') setPointed(next); },
    onPointerLeave: () => setPointed(null),
    onClick: () => toggle(next),
    'aria-pressed': same(picked, next),
  });

  const columns = { gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` };
  const monthAt = (index: number) => weeks[index][0].date.slice(0, 7);
  // The year can start on the last weeks of a month, too few to fit its name before the next one.
  const starts = (index: number) => (index === 0 ? [1, 2].every((next) => monthAt(next) === monthAt(0)) : monthAt(index) !== monthAt(index - 1));

  return (
    <section className="pg-card pg-activity" aria-labelledby="pg-activity-title" ref={section} onKeyDown={(event) => { if (event.key === 'Escape') { setPicked(null); setTip(null); } }}>
      <div className="pg-card-head">
        <h2 id="pg-activity-title">Activity</h2>
        <span className="am-say">
          <span aria-live="polite">{summary()}</span>
          {picked && <button type="button" className="am-all" onClick={() => setPicked(null)}>Show all</button>}
        </span>
      </div>
      <div className="activity-scroll" ref={scroller} onScroll={() => setTip(null)}>
        <div className="activity-months">
          <span className="activity-day-label-spacer" />
          <div className="activity-week-labels" style={columns}>
            {weeks.map((week, index) => starts(index) && (
              <button type="button" className="am-month" key={week[0].date} style={{ gridColumnStart: index + 1 }} aria-label={say(`${monthAt(index)}-01`, { month: 'long', year: 'numeric' })} {...preview({ month: monthAt(index) })}>
                {say(week[0].date, { month: 'short' })}
              </button>
            ))}
          </div>
        </div>
        <div className="activity-body">
          <div className="activity-day-labels" aria-hidden="true">{WEEKDAYS.map((name, index) => <span key={index}>{name}</span>)}</div>
          <div className="activity-weeks" role="group" aria-label="Practice on each day of the last year. Use the arrow keys to move between days." style={columns} onPointerOver={over} onPointerLeave={() => setTip(null)} onKeyDown={move}>
            {weeks.map((week) => (
              <div className="activity-week" key={week[0].date}>
                {week.map((day) => (day.date > today
                  ? <span className="activity-cell activity-level-0" key={day.date} />
                  : <button
                      type="button"
                      className={`activity-cell am-day activity-level-${day.level} ${belongs(day) ? '' : 'am-off'}`}
                      key={day.date}
                      data-date={day.date}
                      tabIndex={day.date === reached ? 0 : -1}
                      aria-pressed={same(picked, { day: day.date })}
                      aria-label={`${say(day.date, { day: 'numeric', month: 'long', year: 'numeric' })}: ${day.runs ? count(day.runs, 'run') : 'no runs'}`}
                      onClick={() => { setReached(day.date); toggle({ day: day.date }); }}
                      onFocus={(event) => { if (event.currentTarget.matches(':focus-visible')) point(event.currentTarget); }}
                      onBlur={() => setTip(null)}
                    />))}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="activity-legend">
        <span>Less</span>
        <i className="activity-cell activity-level-0" />
        {[1, 2, 3, 4].map((level) => <button type="button" className="am-shade" key={level} aria-label={`${ACTIVITY_LEVELS[level]} a day`} {...preview({ level })}><i className={`activity-cell activity-level-${level}`} /></button>)}
        <span>More</span>
      </div>
      {tip && (
        <div className="am-tip" style={{ left: tip.x, top: tip.y }} aria-hidden="true">
          <span><strong>{tip.cell.runs ? count(tip.cell.runs, 'run') : 'No runs'}</strong>{[tip.cell.seconds ? formatDuration(tip.cell.seconds) : '', tip.cell.best ? `best ${Math.round(tip.cell.best)} wpm` : ''].filter(Boolean).map((part) => ` · ${part}`).join('')}</span>
          <small>{say(tip.cell.date, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}</small>
        </div>
      )}
    </section>
  );
}
