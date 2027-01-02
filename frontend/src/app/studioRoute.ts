import { Trophy, UserRound, type LucideIcon } from 'lucide-react';
import { DailyIcon, DashboardIcon, ExamIcon, LeaderboardIcon, LearnIcon, ProgressIcon, RaceIcon, SettingsIcon, SpeedIcon } from './NavIcons';

/** `tint` names a colour in the styles: --tint-stats, and so on. */
interface PageInfo { title: string; icon: LucideIcon | typeof SpeedIcon; tint: string }

const RANKINGS: PageInfo = { title: 'Rankings', icon: LeaderboardIcon, tint: 'board' };

export const PAGES = {
  test: { title: 'Speed test', icon: SpeedIcon, tint: 'test' },
  learn: { title: 'Learn to type', icon: LearnIcon, tint: 'learn' },
  progress: { title: 'My progress', icon: ProgressIcon, tint: 'stats' },
  daily: { title: 'Daily challenge', icon: DailyIcon, tint: 'daily' },
  race: { title: 'Race online', icon: RaceIcon, tint: 'race' },
  room: { title: 'Race with friends', icon: RaceIcon, tint: 'race' },
  challenge: { title: 'Challenge', icon: Trophy, tint: 'race' },
  leaderboard: RANKINGS,
  league: RANKINGS,
  friends: RANKINGS,
  exam: { title: 'Exam practice', icon: ExamIcon, tint: 'other' },
  ownText: { title: 'Your own text', icon: SpeedIcon, tint: 'test' },
  settings: { title: 'Settings', icon: SettingsIcon, tint: 'other' },
  privacy: { title: 'Privacy', icon: SettingsIcon, tint: 'other' },
  certificate: { title: 'Certificate', icon: Trophy, tint: 'other' },
  profile: { title: 'Profile', icon: UserRound, tint: 'other' },
  admin: { title: 'Admin', icon: DashboardIcon, tint: 'other' },
} satisfies Record<string, PageInfo>;
export type PageName = keyof typeof PAGES;

const PATHS = new Map<string, PageName>([
  ['/learn', 'learn'], ['/stats', 'progress'], ['/daily', 'daily'], ['/game-zone', 'race'],
  ['/leaderboard', 'leaderboard'], ['/league', 'league'], ['/friends', 'friends'],
  ['/exam', 'exam'], ['/own-text', 'ownText'], ['/settings', 'settings'], ['/privacy', 'privacy'], ['/admin', 'admin'],
]);
/** Pages about one thing, which is named in the address. */
const CODED: Array<[PageName, RegExp]> = [['profile', /^\/u\/([^/]+)/], ['challenge', /^\/challenge\/([^/]+)/], ['certificate', /^\/certificate\/([^/]+)/]];

/** Which page an address opens. `code` is the player, room, challenge or certificate in it. Any other address is the speed test. */
export function readRoute(path: string): { page: PageName; code: string } {
  const page = PATHS.get(path);
  if (page) return { page, code: '' };
  const room = path.match(/^\/room(?:\/([^/]*))?\/?$/);
  if (room) return { page: 'room', code: (room[1] ?? '').toLowerCase() };
  for (const [name, pattern] of CODED) {
    const code = path.match(pattern)?.[1];
    if (code) return { page: name, code };
  }
  return { page: 'test', code: '' };
}

/** The speed test and the lessons share one typing area. Every other page uses the full width. */
export const isPractice = (page: PageName) => page === 'test' || page === 'learn';
export const isRankings = (page: PageName) => PAGES[page] === RANKINGS;
