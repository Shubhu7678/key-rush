import { ArrowRight, Check, Gauge, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { UserStats } from '../../api';
import { nextSpeedMilestone } from '../../lib/progress';
import { t } from '../../lib/i18n';

function GoalCard({ icon: Icon, title, value, target, note, action, to, done }: {
  icon: LucideIcon; title: string; value: number; target: number; note: string; action: string; to: string; done?: boolean;
}) {
  const ring = 2 * Math.PI * 24;
  const share = Math.min(1, target ? value / target : 0);
  return (
    <Link to={to} className={`gl ${done ? 'gl-done' : ''}`}>
      <span className="gl-ring" role="img" aria-label={t('{0}% of the way', Math.round(share * 100))}>
        <svg viewBox="0 0 56 56" aria-hidden="true">
          <circle cx="28" cy="28" r="24" className="gl-track" />
          <circle cx="28" cy="28" r="24" className="gl-fill" strokeDasharray={ring} strokeDashoffset={ring * (1 - share)} />
        </svg>
        {done ? <Check size={22} strokeWidth={3} aria-hidden="true" /> : <Icon size={20} aria-hidden="true" />}
      </span>
      <span className="gl-copy">
        <strong>{title}</strong>
        <span>{note}</span>
      </span>
      <span className="gl-action">{action} <ArrowRight size={13} /></span>
    </Link>
  );
}

export default function SpeedGoal({ stats }: { stats: UserStats | null }) {
  const best = Math.round(stats?.bestWpm ?? 0);
  const target = nextSpeedMilestone(best);
  return <GoalCard icon={Gauge} title={t('Reach {0} WPM', target)} value={best} target={target} note={best ? t('{0} to go · best {1}', target - best, best) : t('Set your first speed record')} action={t('Speed test')} to="/" />;
}
