import { Suspense, useEffect, type ReactNode } from 'react';
import { GoogleOAuthProvider } from '@react-oauth/google';
import { Navigate, Route, Routes } from 'react-router-dom';
import { LoadingScreen } from '../components/Loading';
import AuthPage from '../features/account/AuthPage';
import RaceInvites from '../features/race/RaceInvites';
import { usePresence } from '../hooks/usePresence';
import { useTheme } from '../hooks/useTheme';
import { applyTextSize } from '../lib/textSize';
import Studio from './Studio';
import { dismissBoot } from './boot';
import { ForgotPage, ReminderOffPage, ResetPage } from './pages';
import { useAccount } from './useAccount';
import { LOCALE } from '../lib/i18n';

applyTextSize();

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const fullScreen = (page: ReactNode) => <Suspense fallback={<LoadingScreen />}>{page}</Suspense>;

/** Who is playing, and the pages that stand alone. Everything with the menu around it is in Studio. */
export default function App() {
  const { theme, toggleTheme } = useTheme();
  const { user, token, checking, completeSignIn, changeCountry, changeProfile, signOut } = useAccount();
  const online = usePresence(token);
  useEffect(() => {
    if (!checking) dismissBoot();
  }, [checking]);

  const page = (
    <RaceInvites token={user ? token : ''} online={online}>
      <Routes>
        {/* Everyone starts on the speed test. This was once a page of its own, so old links still land somewhere. */}
        <Route path="/start" element={<Navigate to="/" replace />} />
        <Route path="/login" element={<AuthPage mode="login" theme={theme} onToggleTheme={toggleTheme} onAuth={completeSignIn} />} />
        <Route path="/signup" element={<AuthPage mode="signup" theme={theme} onToggleTheme={toggleTheme} onAuth={completeSignIn} />} />
        <Route path="/forgot" element={fullScreen(<ForgotPage />)} />
        <Route path="/reset" element={fullScreen(<ResetPage onAuth={completeSignIn} />)} />
        <Route path="/reminder-off" element={fullScreen(<ReminderOffPage />)} />
        <Route
          path="*"
          element={checking ? <LoadingScreen /> : (
            <Studio user={user} token={token} online={online} onSignOut={signOut} onCountryChange={changeCountry} onProfileChange={changeProfile} theme={theme} onToggleTheme={toggleTheme} />
          )}
        />
      </Routes>
    </RaceInvites>
  );
  return GOOGLE_CLIENT_ID ? <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID} locale={LOCALE?.slice(0, 2)}>{page}</GoogleOAuthProvider> : page;
}
