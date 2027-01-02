import { Link } from 'react-router-dom';
import { t, tx } from '../../lib/i18n';

/** Written from what the code really stores. When that changes, this page has to change with it. */
export default function PrivacyPage() {
  return (
    <article className="game-zone pv">
      <h1>{t('Privacy')}</h1>
      <p>{t('KeyRush keeps what it needs to save your progress and run the leaderboards. We don’t show ads and we don’t sell your data.')}</p>

      <h2>{t('If you have an account')}</h2>
      <ul>
        <li>{tx('{0} your name, email address, username, and country if it is known. If you use a password, we keep only a scrambled form of it that cannot be read back. If you sign in with Google, we keep the number Google uses for you.', <b>{t('About you:')}</b>)}</li>
        <li>{tx('{0} speed, accuracy, mistakes per key, the length of each run and when you played. Your friends, race invites, challenges and certificates are kept too.', <b>{t('Your typing:')}</b>)}</li>
        <li>{tx('{0} such as your daily goal. If you turn on the streak reminder, we also keep your time zone.', <b>{t('Your settings:')}</b>)}</li>
      </ul>

      <h2>{t('If you play as a guest')}</h2>
      <p>{t('Your results are kept in your own browser. We also record each guest game for 90 days: speed, accuracy, the kind of test, and roughly where and on what it was played. It carries a random number for your browser, not your name.')}</p>

      <h2>{t('While you are here')}</h2>
      <p>{t('To show who is online, we note the page you are on, your country and city, and your kind of device and browser. This disappears about two minutes after you leave. Your internet address is used to stop abuse and is kept for an hour at most. The person who runs KeyRush can also see a list of the latest 200 events, such as a sign-up or a finished test, and how many requests each account sent per day. Those counts are deleted after 30 days.')}</p>

      <h2>{t('When something breaks')}</h2>
      <p>{t('If a page stops working, KeyRush sends us the error message, the page it happened on, and your kind of device and browser, so we can fix it. It does not say who you are, and it is deleted 30 days after the problem last happened.')}</p>

      <h2>{t('What others can see')}</h2>
      <p>{tx('Your name, username, country, speeds, level and race results are public, on the leaderboards and on your profile. Your email address is never shown. While you are online, others can see your name and today’s typing time. You can turn that off in {0}. Anyone with the link to a certificate or a challenge can open it.', <Link to="/settings">{t('Settings')}</Link>)}</p>

      <h2>{t('Who helps us run it')}</h2>
      <p>{t('The site runs on Vercel, the data is stored with MongoDB, emails are sent through an email service such as Gmail, and Google provides the fonts and the Google sign-in button. They handle data for us or receive a request from your browser when you use the site.')}</p>

      <h2>{t('In your browser')}</h2>
      <p>{t('KeyRush stores your login, your theme and other choices, your latest runs and any text of your own in this browser. Your own texts are never sent to us.')}</p>

      <h2>{t('Deleting your data')}</h2>
      <p>{tx('You can delete your account at any time in {0}. Your results, records, friends, certificates and personal details are removed at once and cannot be brought back. Guest results in your browser go when you clear the site’s data.', <Link to="/settings">{t('Settings')}</Link>)}</p>
      <p>{t('Questions? Reply to any email you have received from KeyRush.')}</p>
      <p className="pv-date">{t('Last changed on 1 January 2027.')}</p>
    </article>
  );
}
