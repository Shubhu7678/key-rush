import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, ChartColumn, Gauge, Ghost, LayoutDashboard, RotateCcw, ShieldCheck, TriangleAlert, Users } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { getAdminOverview, getProblems, type Account, type AdminOverview, type Problem } from '../../api';
import { PageSkeleton } from '../../components/Loading';
import AdminInsights from './AdminInsights';
import AdminOverviewTab from './AdminOverviewTab';
import AdminProblems from './AdminProblems';
import AdminUsage from './AdminUsage';
import AdminUsers from './AdminUsers';
import Guests from './Guests';
import VisitList from './VisitList';
import { number } from './adminText';
import { LOCALE, t } from '../../lib/i18n';

const SECTIONS = [
  { id: 'overview', label: t('Overview'), icon: LayoutDashboard },
  { id: 'insights', label: t('Insights'), icon: ChartColumn },
  { id: 'users', label: t('Users'), icon: Users },
  { id: 'guests', label: t('Guests'), icon: Ghost },
  { id: 'activity', label: t('Activity'), icon: Activity },
  { id: 'usage', label: t('Usage'), icon: Gauge },
  { id: 'problems', label: t('Problems'), icon: TriangleAlert },
] as const;
type SectionId = (typeof SECTIONS)[number]['id'];

export default function AdminPage({ user, token, onProblemsSeen }: { user: Account | null; token: string; onProblemsSeen: (latest: string) => void }) {
  const [problems, setProblems] = useState<Problem[] | null>(null);
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  // The section lives in the URL (#users), so refresh and the back button keep your place.
  const { hash } = useLocation();
  const section: SectionId = SECTIONS.find((item) => `#${item.id}` === hash)?.id ?? 'overview';

  const load = useCallback(() => {
    if (!user?.isAdmin) return undefined;
    const stop = new AbortController();
    const { signal } = stop;
    setLoading(true);
    setError('');
    getAdminOverview(token, signal)
      .then((next) => { if (!signal.aborted) setData(next); })
      .catch((reason) => { if (!signal.aborted) setError(reason instanceof Error ? reason.message : t('Could not load the dashboard.')); })
      .finally(() => { if (!signal.aborted) setLoading(false); });
    getProblems(token, signal).then(({ errors }) => { if (!signal.aborted) setProblems(errors); }).catch(() => undefined);
    return () => stop.abort();
  }, [token, user?.isAdmin]);

  useEffect(load, [load]);
  // Looked at only once they are really on screen, so the mark in the menu stays until then.
  const latest = problems?.[0]?.lastAt;
  useEffect(() => { if (section === 'problems' && latest) onProblemsSeen(latest); }, [section, latest, onProblemsSeen]);
  // On a phone the tabs scroll sideways: bring the chosen one into view, without moving the page.
  const menu = useRef<HTMLElement>(null);
  const ready = data !== null;
  useEffect(() => {
    const tab = menu.current?.querySelector<HTMLElement>('[aria-current]');
    if (menu.current && tab) menu.current.scrollLeft = tab.offsetLeft - menu.current.offsetLeft - 40;
  }, [section, ready]);
  // Keep "online now" honest without pressing Refresh. A hidden tab doesn't need it.
  useEffect(() => {
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') load(); }, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  if (!user?.isAdmin) {
    return <div className="game-zone"><section className="lobby-record"><div className="lobby-record-empty"><ShieldCheck size={20} /><div><strong>{t('Admin access only.')}</strong><span>{t('Sign out, then sign in with the admin account.')}</span></div></div></section></div>;
  }
  if (!data) {
    return <div className="game-zone">{error ? <p className="arena-error" role="alert">{error}</p> : <PageSkeleton shape="dashboard" label={t('Loading dashboard')} />}</div>;
  }

  return (
    <div className="game-zone pg ad-page">
      <header className="ad-header">
        <h1>{t('Admin dashboard')}</h1>
        <span title={t('Days are counted in UTC. User totals leave out guest games; see the Guests tab.')}>{t('Updated {0}', new Date(data.generatedAt).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' }))}</span>
        <button className="secondary-button compact-button" onClick={load} disabled={loading}><RotateCcw size={14} /> {loading ? t('Refreshing…') : t('Refresh')}</button>
      </header>
      {error && <p className="arena-error" role="alert">{error}</p>}
      <nav ref={menu} className="ad-tabs ad-menu" aria-label={t('Dashboard sections')}>
        {SECTIONS.map(({ id, label, icon: Icon }) => (
          <Link key={id} to={{ hash: id }} replace aria-current={section === id ? 'page' : undefined}>
            <Icon size={16} aria-hidden="true" /> {label}
            {id === 'users' && <small>{number(data.users.total)}</small>}
            {id === 'problems' && Boolean(problems?.length) && <small>{problems!.length}</small>}
          </Link>
        ))}
      </nav>
      <div className="ad-content">
        {section === 'overview' && <AdminOverviewTab data={data} me={user.id} />}
        {section === 'insights' && <AdminInsights data={data} />}
        {section === 'users' && <AdminUsers token={token} updated={data.generatedAt} />}
        {section === 'guests' && <Guests guests={data.guests} online={data.online} />}
        {section === 'usage' && <AdminUsage token={token} updated={data.generatedAt} />}
        {section === 'problems' && <AdminProblems problems={problems} token={token} onSolved={(id) => setProblems((list) => list?.filter((item) => item.id !== id) ?? null)} />}
        {section === 'activity' && <VisitList logs={data.logs} me={user.id} />}
      </div>
    </div>
  );
}
