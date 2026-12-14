import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Copy, Globe2, UserRound } from 'lucide-react';
import { getPublicProfile, type Account, type PublicProfile } from './api';
import { countryFlag, countryName } from './countries';
import { buildModeRecords } from './keyStats';
import { PageSkeleton } from './Loading';
import { levelInfo, XP_PER_LEVEL } from './progress';
import { formatClock, PersonalBests, RankCell } from './ProgressExtras';

export default function PublicProfilePage({ username, user }: { username: string; user: Account | null }) {
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setProfile(null);
    setError('');
    getPublicProfile(username).then(({ profile: loaded }) => setProfile(loaded)).catch((reason) => setError(reason instanceof Error ? reason.message : 'Could not load this profile.'));
  }, [username]);

  if (error) {
    return <div className="game-zone"><section className="lobby-record"><div className="lobby-record-empty"><UserRound size={20} /><div><strong>{error}</strong><span>Check the spelling, or find people on the leaderboard.</span></div><Link to="/leaderboard" className="secondary-button">Leaderboard</Link></div></section></div>;
  }
  if (!profile) return <div className="game-zone"><PageSkeleton shape="profile" label="Loading profile" /></div>;

  const isMe = user?.username === profile.username;
  const { level, title, intoLevel, fraction } = levelInfo(profile.totalXp);
  const firstName = profile.name.split(' ')[0];
  const ranked = profile.rankings.filter((test) => test.best !== null);
  const url = `${window.location.origin}/u/${profile.username}`;

  return (
    <div className="game-zone pg pub-page">
      {isMe && (
        <div className="pub-own">
          <span>This is your public profile. Share it anywhere.</span>
          <button className="secondary-button compact-button" onClick={() => { navigator.clipboard.writeText(url).catch(() => undefined); setCopied(true); window.setTimeout(() => setCopied(false), 1600); }}>
            {copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy link</>}
          </button>
        </div>
      )}
      <section className="pg-profile" aria-label={`${profile.name}'s profile`}>
        <div className="pg-profile-id">
          <div className="pg-profile-top">
            <span className="pg-avatar" aria-hidden="true">{profile.name.trim().charAt(0).toUpperCase()}{profile.country && <span className="pg-avatar-flag">{countryFlag(profile.country)}</span>}</span>
            <div className="pg-profile-name">
              <h1>{profile.name}</h1>
              <span>@{profile.username} · {title}</span>
              <span>{profile.country ? `${countryName(profile.country)} · ` : ''}Joined {new Date(profile.joinedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            </div>
          </div>
          <div className="pg-level" role="progressbar" aria-label={`Level ${level}`} aria-valuemin={0} aria-valuemax={XP_PER_LEVEL} aria-valuenow={intoLevel}>
            <strong>{level}</strong><span className="pg-level-bar"><span style={{ width: `${fraction * 100}%` }} /></span><small>{profile.totalXp.toLocaleString()} XP</small>
          </div>
        </div>
        <dl className="pg-profile-stats">
          <div><dt>Tests completed</dt><dd>{profile.gamesPlayed.toLocaleString()}</dd></div>
          <div><dt>Time typing</dt><dd>{formatClock(profile.totalDurationSeconds)}</dd></div>
          <div><dt>Best speed</dt><dd>{Math.round(profile.bestWpm)}<small>wpm</small></dd></div>
          <div><dt>Races won</dt><dd>{profile.raceWins}</dd></div>
        </dl>
      </section>

      {ranked.length > 0 && (
        <section className="pg-card" aria-labelledby="pub-ranks">
          <div className="pg-card-head"><h2 id="pub-ranks">Leaderboard ranks</h2><Link to="/leaderboard" className="lobby-record-link">Full leaderboard <ArrowRight size={14} /></Link></div>
          <div className="pg-rank-rows">
            {ranked.map((test) => (
              <div className="pg-rank-row" key={test.seconds}>
                <div className="pg-rank-test"><strong>{test.seconds} seconds</strong><span><b>{Math.round(test.best ?? 0)}</b> wpm best</span></div>
                <RankCell label="World" place={test.world} icon={<Globe2 size={13} aria-hidden="true" />} />
                {profile.country ? <RankCell label={countryName(profile.country)} place={test.country} icon={<span aria-hidden="true">{countryFlag(profile.country)}</span>} /> : <span />}
              </div>
            ))}
          </div>
        </section>
      )}

      {profile.gamesPlayed > 0 && <PersonalBests time={buildModeRecords(profile.modeRecords, 'time', [15, 30, 60, 120])} words={buildModeRecords(profile.modeRecords, 'words', [10, 25, 50, 100])} />}

      {!isMe && (
        <section className="pub-cta">
          <div><strong>Think you’re faster than {firstName}?</strong><span>Take a 30-second test and see where you land on the leaderboard.</span></div>
          <Link to="/" className="primary-button lobby-join">Take the test <ArrowRight size={17} /></Link>
        </section>
      )}
    </div>
  );
}
