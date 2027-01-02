import { Trophy, UserRound, type LucideIcon } from 'lucide-react';
import { DailyIcon, DashboardIcon, ExamIcon, LeaderboardIcon, LearnIcon, ProgressIcon, RaceIcon, SettingsIcon, SpeedIcon } from './NavIcons';
import { t } from '../lib/i18n';

/** `tint` names a colour in the styles: --tint-stats, and so on. */
interface PageInfo { title: string; icon: LucideIcon | typeof SpeedIcon; tint: string }

const RANKINGS: PageInfo = { title: t('Rankings'), icon: LeaderboardIcon, tint: 'board' };

export const PAGES = {
  test: { title: t('Speed test'), icon: SpeedIcon, tint: 'test' },
  learn: { title: t('Learn to type'), icon: LearnIcon, tint: 'learn' },
  progress: { title: t('My progress'), icon: ProgressIcon, tint: 'stats' },
  daily: { title: t('Daily challenge'), icon: DailyIcon, tint: 'daily' },
  race: { title: t('Race online'), icon: RaceIcon, tint: 'race' },
  room: { title: t('Race with friends'), icon: RaceIcon, tint: 'race' },
  challenge: { title: t('Challenge'), icon: Trophy, tint: 'race' },
  leaderboard: RANKINGS,
  league: RANKINGS,
  friends: RANKINGS,
  exam: { title: t('Exam practice'), icon: ExamIcon, tint: 'other' },
  ownText: { title: t('Your own text'), icon: SpeedIcon, tint: 'test' },
  settings: { title: t('Settings'), icon: SettingsIcon, tint: 'other' },
  privacy: { title: t('Privacy'), icon: SettingsIcon, tint: 'other' },
  certificate: { title: t('Certificate'), icon: Trophy, tint: 'other' },
  profile: { title: t('Profile'), icon: UserRound, tint: 'other' },
  admin: { title: t('Admin'), icon: DashboardIcon, tint: 'other' },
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
