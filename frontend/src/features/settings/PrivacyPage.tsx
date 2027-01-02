import { Link } from 'react-router-dom';

/** Written from what the code really stores. When that changes, this page has to change with it. */
export default function PrivacyPage() {
  return (
    <article className="game-zone pv">
      <h1>Privacy</h1>
      <p>KeyRush keeps what it needs to save your progress and run the leaderboards. We don’t show ads and we don’t sell your data.</p>

      <h2>If you have an account</h2>
      <ul>
        <li><b>About you:</b> your name, email address, username, and country if it is known. If you use a password, we keep only a scrambled form of it that cannot be read back. If you sign in with Google, we keep the number Google uses for you.</li>
        <li><b>Your typing:</b> speed, accuracy, mistakes per key, the length of each run and when you played. Your friends, race invites, challenges and certificates are kept too.</li>
        <li><b>Your settings:</b> such as your daily goal. If you turn on the streak reminder, we also keep your time zone.</li>
      </ul>

      <h2>If you play as a guest</h2>
      <p>Your results are kept in your own browser. We also record each guest game for 90 days: speed, accuracy, the kind of test, and roughly where and on what it was played. It carries a random number for your browser, not your name.</p>

      <h2>While you are here</h2>
      <p>To show who is online, we note the page you are on, your country and city, and your kind of device and browser. This disappears about two minutes after you leave. Your internet address is used to stop abuse and is kept for an hour at most. The person who runs KeyRush can also see a list of the latest 200 events, such as a sign-up or a finished test, and how many requests each account sent per day. Those counts are deleted after 30 days.</p>

      <h2>When something breaks</h2>
      <p>If a page stops working, KeyRush sends us the error message, the page it happened on, and your kind of device and browser, so we can fix it. It does not say who you are, and it is deleted 30 days after the problem last happened.</p>

      <h2>What others can see</h2>
      <p>Your name, username, country, speeds, level and race results are public, on the leaderboards and on your profile. Your email address is never shown. While you are online, others can see your name and today’s typing time. You can turn that off in <Link to="/settings">Settings</Link>. Anyone with the link to a certificate or a challenge can open it.</p>

      <h2>Who helps us run it</h2>
      <p>The site runs on Vercel, the data is stored with MongoDB, emails are sent through an email service such as Gmail, and Google provides the fonts and the Google sign-in button. They handle data for us or receive a request from your browser when you use the site.</p>

      <h2>In your browser</h2>
      <p>KeyRush stores your login, your theme and other choices, your latest runs and any text of your own in this browser. Your own texts are never sent to us.</p>

      <h2>Deleting your data</h2>
      <p>You can delete your account at any time in <Link to="/settings">Settings</Link>. Your results, records, friends, certificates and personal details are removed at once and cannot be brought back. Guest results in your browser go when you clear the site’s data.</p>
      <p>Questions? Reply to any email you have received from KeyRush.</p>
      <p className="pv-date">Last changed on 1 January 2027.</p>
    </article>
  );
}
