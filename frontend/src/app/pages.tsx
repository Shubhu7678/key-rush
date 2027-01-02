import { lazy, Suspense, type ComponentProps, type ComponentType } from 'react';
import ErrorState from '../components/ErrorState';

/**
 * Every page except the speed test and the lessons is its own file, fetched when somebody goes there. The ones most
 * people open next are fetched quietly once the first page is ready, and any other as soon as a link to it is touched.
 */
type Load<P> = () => Promise<{ default: ComponentType<P> }>;

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** After an update the old files are gone, so a tab that was open all along has to start again to find the new ones. */
async function wasUpdated() {
  const running = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.getAttribute('src');
  if (!running) return false;
  const answer = await fetch('/', { cache: 'no-store' });
  return answer.ok && !(await answer.text()).includes(running);
}

const Missing = () => <div className="game-zone"><ErrorState message="Failed to fetch" onRetry={() => window.location.reload()} /></div>;

export async function fetchPage<P extends object>(load: Load<P>, updated = wasUpdated, reload = () => window.location.reload(), pauseMs = 800): Promise<{ default: ComponentType<P> }> {
  try {
    return await load();
  } catch {
    await wait(pauseMs);
    try {
      return await load();
    } catch {
      if (!await updated().catch(() => false)) return { default: Missing as ComponentType<P> };
      reload();
      // The page is about to go away; nothing should be drawn before it does.
      return new Promise(() => undefined);
    }
  }
}

const page = <P extends object>(load: Load<P>) => lazy<ComponentType<P>>(() => fetchPage(load));

const load = {
  race: () => import('../features/race/GameZone'),
  daily: () => import('../features/daily/DailyPage'),
  leaderboard: () => import('../features/rankings/LeaderboardPage'),
  league: () => import('../features/rankings/LeaguePage'),
  friends: () => import('../features/rankings/FriendsPage'),
  progress: () => import('../features/progress/ProgressPage'),
  settings: () => import('../features/settings/SettingsPage'),
  exam: () => import('../features/exam/ExamPage'),
  ownText: () => import('../features/own-text/OwnTextPage'),
  privacy: () => import('../features/settings/PrivacyPage'),
  room: () => import('../features/race/RoomPage'),
  certificate: () => import('../features/exam/CertificatePage'),
  profile: () => import('../features/progress/PublicProfilePage'),
  challenge: () => import('../features/race/ChallengePage'),
  admin: () => import('../features/admin/AdminPage'),
  password: () => import('../features/account/PasswordReset'),
  share: () => import('../features/race/ShareDialog'),
};

export const GameZone = page(load.race);
export const DailyPage = page(load.daily);
export const LeaderboardPage = page(load.leaderboard);
export const LeaguePage = page(load.league);
export const FriendsPage = page(load.friends);
export const ProgressPage = page(load.progress);
export const SettingsPage = page(load.settings);
export const ExamPage = page(load.exam);
export const OwnTextPage = page(load.ownText);
export const PrivacyPage = page(load.privacy);
export const RoomPage = page(load.room);
export const CertificatePage = page(load.certificate);
export const PublicProfilePage = page(load.profile);
export const ChallengePage = page(load.challenge);
export const AdminPage = page(load.admin);
export const ForgotPage = page(async () => ({ default: (await load.password()).ForgotPage }));
export const ResetPage = page(async () => ({ default: (await load.password()).ResetPage }));
export const ReminderOffPage = page(async () => ({ default: (await load.password()).ReminderOffPage }));

const Share = page(load.share);
/** Waits by itself, so the results behind it stay where they are. */
export const ShareDialog = (props: ComponentProps<typeof Share>) => <Suspense fallback={null}><Share {...props} /></Suspense>;

const PATHS: Array<[RegExp, keyof typeof load]> = [
  [/^\/game-zone/, 'race'], [/^\/daily/, 'daily'], [/^\/leaderboard/, 'leaderboard'], [/^\/league/, 'league'], [/^\/friends/, 'friends'],
  [/^\/stats/, 'progress'], [/^\/settings/, 'settings'], [/^\/exam/, 'exam'], [/^\/own-text/, 'ownText'], [/^\/privacy/, 'privacy'],
  [/^\/room(\/|$)/, 'room'], [/^\/certificate\//, 'certificate'], [/^\/u\//, 'profile'], [/^\/challenge\//, 'challenge'], [/^\/admin/, 'admin'],
  [/^\/(forgot|reset|reminder-off)/, 'password'],
];
export const pageAt = (path: string) => PATHS.find(([pattern]) => pattern.test(path))?.[1] ?? null;

/** A failure here is no problem: the page is asked for again when it is opened. */
const early = (name: keyof typeof load | null) => { if (name) load[name]().catch(() => undefined); };

/** Called once as the app starts. */
export function preparePages() {
  early(pageAt(window.location.pathname));
  const touched = (event: Event) => {
    const link = event.target instanceof Element ? event.target.closest('a') : null;
    if (link && link.origin === window.location.origin) early(pageAt(link.pathname));
  };
  for (const name of ['pointerover', 'pointerdown', 'focusin']) document.addEventListener(name, touched, { passive: true });
  // Not for someone who asked their browser to save data.
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  const quiet = window.requestIdleCallback ?? ((job: () => void) => window.setTimeout(job, 1));
  window.setTimeout(() => quiet(() => { (['daily', 'race', 'leaderboard', 'progress'] as const).forEach(early); }), 2500);
}
