# KeyRush

KeyRush is a typing-practice app (MongoDB, Express, React, Node) with guided lessons, speed tests, a daily challenge, live races, leaderboards and progress tracking. Everything except saving results works without an account.

## Requirements

- Node.js 20.19 or newer
- MongoDB running locally or a MongoDB Atlas connection string

## Setup

1. Install dependencies from the project root:

   ```sh
   npm install
   ```

2. Create a file named `backend/.env`. The next steps say what goes in it. Git ignores this file, so its secrets stay on your computer.

3. Set `MONGODB_URI` to your MongoDB connection string and set `JWT_SECRET` to a private random value. For example, run `openssl rand -hex 32` and put its output in `backend/.env`. Keep that secret private. The backend exits at startup if the secret is missing.

4. To enable Google sign-in, create a **Web application** OAuth client in the [Google Cloud Console](https://console.cloud.google.com/auth/clients). Configure the OAuth consent screen and add the exact frontend origins (for local development, `http://localhost:5173`; add your deployed frontend origin too). Copy the client ID into `GOOGLE_CLIENT_ID` in `backend/.env`, and create `frontend/.env.local` containing:

   ```sh
   VITE_GOOGLE_CLIENT_ID=your-google-oauth-client-id
   ```

   Use the same client ID in both places. It is a public identifier, not a client secret. Do not put a Google client secret in the frontend. Restart the dev servers after changing environment values. For deployment, configure `GOOGLE_CLIENT_ID` in the backend environment and `VITE_GOOGLE_CLIENT_ID` plus `VITE_API_URL` in the frontend build environment; `VITE_API_URL` should point to the backend API base URL (including `/api`).

5. Optional: to offer "Forgot password?" and to check new email addresses with a 6-digit code, set `SMTP_USER`, `SMTP_PASSWORD` and `APP_URL` (the website's address) in the backend environment. With Gmail, turn on 2-Step Verification and use an [app password](https://myaccount.google.com/apppasswords). For another mail service, also set `SMTP_HOST`, `SMTP_PORT` and `EMAIL_FROM`. Without these the link stays hidden and new accounts need no code.

6. Optional: to offer the streak reminder email, also set `CRON_SECRET` in the backend environment to a private random value (`openssl rand -hex 32`). On Vercel the timer in `backend/vercel.json` then runs once a day, shortly after 14:00 UTC. Without the secret the switch stays hidden in Settings. If you change the hour, change `REMINDER_HOUR_UTC` in `backend/src/lib/reminders.ts` too.

7. Start the API and Vite app together:

   ```sh
   npm run dev
   ```

8. Open [http://localhost:5173](http://localhost:5173). The API runs at [http://localhost:4000](http://localhost:4000).

## Scripts

- `npm run dev` starts the frontend and backend in parallel.
- `npm run build` type-checks and production-builds both workspaces.
- `npm test` runs the frontend tests.
- `npm run trim -w backend` runs the clean-up in `backend/src/scripts/trim.ts` on the database named in `backend/.env`.

## Where things are

```text
frontend/src
  main.tsx      starts the app
  app/          the frame around every page: routes, sidebar, top bar, phone menu, error catching
  features/     one folder per part of the app, with its pages, hooks and logic
                account, admin, daily, exam, lessons, own-text, practice, progress, race, rankings, settings, speed-test
  components/   pieces that several features share, such as the typing input and the passage
  hooks/        shared React hooks
  lib/          shared logic without any interface: metrics, formatting, saved runs, sounds
  api/          every call to the server, one file per subject; import from `api`
  text/         the sentences people type
  styles/       index.css lists the files in order; a later file wins over an earlier one

backend/src
  server.ts     starts the API on your computer
  app.ts        security headers, limits and the list of routes
  routes/       one file per subject; reads the request and sends the answer
  lib/          the logic behind the routes: races, totals, leagues, mail, tokens
  models/       the MongoDB collections
  middleware/   sign-in checks and rate limits
```

Tests sit next to the file they check, as `name.test.ts`.

## Good to know

- All API routes start with `/api`. `GET /api/health` answers when the server is up.
- Races are kept in MongoDB, so several server instances can share them. If nobody joins within seven seconds, bots fill the empty lanes.
- Routes use `Router` from `backend/src/lib/router.ts`. It passes errors from async handlers to the error handler in `app.ts`, so a handler needs no wrapper of its own.
