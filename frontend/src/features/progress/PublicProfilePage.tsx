import { useEffect, useState } from 'react';
import { ArrowRight, Check, Copy, UserPlus, UserRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { addFriend, getPublicProfile, type Account, type PublicProfile } from '../../api';
import { PageSkeleton } from '../../components/Loading';
import { countryFlag, countryName } from '../../lib/countries';
import { formatDuration, initial, plural } from '../../lib/format';
import { buildModeRecords } from '../../lib/keyStats';
import { levelInfo } from '../../lib/progress';
import PersonalBests from './PersonalBests';
import { RankCards } from './Rankings';
import { LOCALE, t } from '../../lib/i18n';

export default function PublicProfilePage({ username, user, token }: { username: string; user: Account | null; token: string }) {
  const [friend, setFriend] = useState('');
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setProfile(null);
    setError('');
    setFriend('');
    const stop = new AbortController();
    getPublicProfile(username, stop.signal).then(({ profile: loaded }) => { if (!stop.signal.aborted) setProfile(loaded); }).catch((reason) => { if (!stop.signal.aborted) setError(reason instanceof Error ? reason.message : t('Could not load this profile.')); });
    return () => stop.abort();
  }, [username]);

  if (error) {
    return <div className="game-zone"><section className="lobby-record"><div className="lobby-record-empty"><UserRound size={20} /><div><strong>{error}</strong><span>{t('Check the spelling, or find people on the leaderboard.')}</span></div><Link to="/leaderboard" className="secondary-button">{t('Leaderboard')}</Link></div></section></div>;
  }
  if (!profile) return <div className="game-zone"><PageSkeleton shape="profile" label={t('Loading profile')} /></div>;

  const isMe = user?.username === profile.username;
  const { level, title, intoLevel, levelXp, fraction } = levelInfo(profile.totalXp);
  const firstName = profile.name.split(' ')[0];
  const ranked = profile.rankings.filter((test) => test.best !== null);
  const url = `${window.location.origin}/u/${profile.username}`;

  return (
    <div className="game-zone pg pub-page">
      {isMe && (
        <div className="pub-own">
          <span>{t('This is your public profile. Share it anywhere.')}</span>
          <button className="secondary-button compact-button" onClick={() => { navigator.clipboard.writeText(url).catch(() => undefined); setCopied(true); window.setTimeout(() => setCopied(false), 1600); }}>
            {copied ? <><Check size={14} /> {t('Copied')}</> : <><Copy size={14} /> {t('Copy link')}</>}
          </button>
        </div>
      )}
      <section className="pg-profile" aria-label={t('{0}\'s profile', profile.name)}>
        <div className="pg-profile-id">
          <div className="pg-profile-top">
            <span className="pg-avatar" aria-hidden="true">{initial(profile.name)}{profile.country && <span className="pg-avatar-flag">{countryFlag(profile.country)}</span>}</span>
            <div className="pg-profile-name">
              <h1>{profile.name}</h1>
              <span>@{profile.username} · {title}</span>
              <span>{t('{0}Joined {1}', profile.country ? `${countryName(profile.country)} · ` : '', new Date(profile.joinedAt).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' }))}</span>
            </div>
          </div>
          {user && !isMe && (friend ? <p className="pub-friend" role="status">{friend}</p>
            : <button type="button" className="secondary-button compact-button pub-friend" onClick={() => { addFriend(token, profile.username).then(({ status }) => setFriend(status === 'friends' ? t('You are friends.') : t('Asked to be friends.'))).catch((reason) => setFriend(reason instanceof Error ? reason.message : t('That did not work.'))); }}><UserPlus size={15} /> {t('Add friend')}</button>)}
          <div className="pg-level" role="progressbar" aria-label={t('Level {0}', level)} aria-valuemin={0} aria-valuemax={levelXp} aria-valuenow={intoLevel}>
            <strong>{level}</strong><span className="pg-level-bar"><span style={{ width: `${fraction * 100}%` }} /></span><small>{t('{0} XP', profile.totalXp.toLocaleString())}</small>
          </div>
        </div>
        <dl className="pg-profile-stats">
          <div><dt>{t('Tests completed')}</dt><dd>{profile.gamesPlayed.toLocaleString()}</dd></div>
          <div><dt>{t('Time typing')}</dt><dd>{formatDuration(profile.totalDurationSeconds)}</dd></div>
          <div><dt>{t('Best speed')}</dt><dd>{Math.round(profile.bestWpm)}<small>{t('wpm')}</small></dd></div>
          <div><dt>{t('Race wins')}</dt><dd>{profile.races === 0 ? '–' : profile.raceWins}{profile.races ? <small>{t('of {0}', plural(profile.races, 'race'))}</small> : profile.races === 0 ? <small>{t('no races yet')}</small> : null}</dd></div>
        </dl>
      </section>

      {ranked.length > 0 && (
        <section className="pg-card" aria-labelledby="pub-ranks">
          <div className="pg-card-head"><h2 id="pub-ranks">{t('Leaderboard ranks')}</h2><Link to="/leaderboard" className="lobby-record-link">{t('Full leaderboard')} <ArrowRight size={14} /></Link></div>
          <RankCards tests={ranked} country={profile.country} />
        </section>
      )}

      {profile.gamesPlayed > 0 && <PersonalBests time={buildModeRecords(profile.modeRecords, 'time', [15, 30, 60, 120])} words={buildModeRecords(profile.modeRecords, 'words', [10, 25, 50, 100])} owner={isMe ? user : null} token={token} />}
      {profile.hindiRecords?.length ? <PersonalBests hindi time={buildModeRecords(profile.hindiRecords, 'time', [15, 30, 60, 120])} words={buildModeRecords(profile.hindiRecords, 'words', [10, 25, 50, 100])} owner={isMe ? user : null} token={token} /> : null}

      {!isMe && (
        <section className="pub-cta">
          <div><strong>{t('Think you’re faster than {0}?', firstName)}</strong><span>{t('Take a 30-second test and see where you land on the leaderboard.')}</span></div>
          <Link to="/" className="primary-button lobby-join">{t('Take the test')} <ArrowRight size={17} /></Link>
        </section>
      )}
    </div>
  );
}
