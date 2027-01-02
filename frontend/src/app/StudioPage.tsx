import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Account, ProfileChanges } from '../api';
import PracticePage from '../features/practice/PracticePage';
import type { Practice } from '../features/practice/usePractice';
import { setSound, soundOn } from '../lib/sound';
import { DEFAULT_GOAL_MINUTES, GOAL_DONE, timeNote } from '../lib/typingTime';
import { AdminPage, CertificatePage, ChallengePage, DailyPage, ExamPage, FriendsPage, GameZone, LeaderboardPage, LeaguePage, OwnTextPage, PrivacyPage, ProgressPage, PublicProfilePage, RoomPage, SettingsPage } from './pages';
import type { PageName } from './studioRoute';
import type { Menu } from './useMenu';
import type { Progress } from './useProgress';
import { t } from '../lib/i18n';

interface StudioPageProps {
  page: PageName;
  /** The player, room, challenge or certificate in the address. */
  code: string;
  user: Account | null;
  token: string;
  online: number | null;
  progress: Progress;
  practice: Practice;
  menu: Menu;
  sound: boolean;
  onSound: (on: boolean) => void;
  onSignOut: () => void;
  onCountryChange: (country: string) => void;
  onProfileChange: (changes: ProfileChanges) => Promise<string | null>;
}

export function useSound() {
  const [sound, setOn] = useState(soundOn);
  return [sound, (on: boolean) => { setOn(on); setSound(on); }] as const;
}

/** The page the address asks for. */
export default function StudioPage({ page, code, user, token, online, progress, practice, menu, sound, onSound, onSignOut, onCountryChange, onProfileChange }: StudioPageProps) {
  const navigate = useNavigate();
  const { stats, sessions, goalReached, refresh } = progress;
  const playerName = user?.name ?? t('Guest');

  switch (page) {
    case 'race': {
      const note = goalReached ? GOAL_DONE : timeNote(stats?.typingWeek ?? [], stats?.dailyMinutes ?? DEFAULT_GOAL_MINUTES, stats?.bestDay);
      return (
        <GameZone
          playerName={playerName}
          token={token}
          country={user?.country ?? null}
          raceStats={stats?.raceStats ?? null}
          averageWpm={stats?.averageWpm ?? 0}
          online={online}
          timeNote={token ? note : ''}
          goalReached={goalReached}
          onRaceSaved={refresh}
        />
      );
    }
    case 'room': return <RoomPage code={code} playerName={playerName} token={token} />;
    case 'challenge': return <ChallengePage code={code} user={user} token={token} onSaved={refresh} />;
    case 'daily': return <DailyPage user={user} token={token} goalReached={goalReached} onSaved={refresh} />;
    case 'exam': return <ExamPage user={user} token={token} onSaved={refresh} />;
    case 'ownText': return <OwnTextPage token={token} onSaved={refresh} />;
    case 'certificate': return <CertificatePage code={code} />;
    case 'leaderboard': return <LeaderboardPage user={user} token={token} />;
    case 'league': return <LeaguePage user={user} token={token} />;
    case 'friends': return <FriendsPage user={user} token={token} onChange={menu.setFriendsWaiting} />;
    case 'profile': return <PublicProfilePage username={code} user={user} token={token} />;
    case 'progress': return (
      <ProgressPage
        user={user}
        token={token}
        stats={stats}
        sessions={sessions}
        onSelectLesson={practice.selectLesson}
        onCountryChange={onCountryChange}
        onUsernameChange={(username) => onProfileChange({ username })}
        onGoalChange={progress.changeDailyMinutes}
        onTryTest={(mode, target) => practice.prepare(mode === 'time'
          ? { language: 'english', mode, seconds: target as typeof practice.settings.seconds }
          : { language: 'english', mode, wordPreset: String(target), customWords: String(target) })}
      />
    );
    case 'settings': return (
      <SettingsPage
        key={user?.id ?? 'guest'}
        user={user}
        token={token}
        language={practice.settings.language}
        onLanguage={(language) => practice.change({ language })}
        sound={sound}
        onSound={onSound}
        examMenu={menu.exam}
        onExamMenu={menu.setExam}
        menuGrown={menu.grown}
        fullMenu={menu.full}
        onFullMenu={menu.setFull}
        onChange={onProfileChange}
        onDeleted={() => { onSignOut(); navigate('/', { replace: true }); }}
      />
    );
    case 'privacy': return <PrivacyPage />;
    case 'admin': return <AdminPage user={user} token={token} onProblemsSeen={menu.seeProblems} />;
    case 'test':
    case 'learn': return <PracticePage practice={practice} user={user} token={token} progress={progress} sound={sound} onSound={onSound} />;
  }
}
