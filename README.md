# After the Alert

A browser based investigation game about fictional cyber incidents. The main interface is built with React, TypeScript, and Vite. A no-dependency preview server and SQLite account service use Node's built-in modules.

## Run the offline preview

Use Node 24 or newer. In the project folder, run:

```sh
node --env-file-if-exists=.env server.mjs
```

Open `http://127.0.0.1:4173`. This serves the interface preview and local account API. The SQLite database is created at `data/after-the-alert.sqlite` the first time the server starts. Database files and `.env` are excluded from Git.

## Run the React app

After installing the packages, use two terminals:

```sh
npm install
npm run server
```

```sh
npm run dev
```

Vite proxies `/api` requests to the local SQLite server on port 4173.

## Email verification

Copy `.env.example` to `.env`, then configure `RESEND_API_KEY` and `EMAIL_FROM` with a verified sender. The registration flow stores password hashes, emails a one-time six-digit code, expires it after 15 minutes, rate-limits resend requests, and limits verification attempts. Do not commit real credentials. For local UI work only, set `DEV_EMAIL_MODE=1`; verification emails go to a local development inbox instead of being sent externally.

## Prototype features

- Four investigation cases: an unusual file destination, a service outage timeline, a role-permission change, and an archive retention change.
- Evidence-based claims accept more than one proof path where appropriate.
- A seven-step tutorial uses Case 01 as a guided example.
- Newly signed-in accounts must finish the seven-step tutorial before cases, missions, or hint purchases unlock. Completion is saved to SQLite.
- Daily missions are short event-ordering puzzles. The server awards the escalating seven-day Cybercoin streak only when the submitted order matches the intended event chain. One case hint costs 1,000 Cybercoins.
- A multiplayer workspace mockup shows the proposed shared investigation layout. It has no sessions or matchmaking.
- Account records, verification state, credits, mission claims, and redeemed hints are stored in SQLite.
- All incident data and people are fictional.

## Build and checks

```sh
npm install
npm test
npm run build
```

The API integration test uses a temporary SQLite database and covers registration, email verification, tutorial gating, daily puzzle validation, and reward claims. See [SECURITY_REVIEW.md](SECURITY_REVIEW.md) for the OWASP review scope and remaining deployment work.
