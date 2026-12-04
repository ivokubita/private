# Sejmi kočku

A mobile-first, first-person cartoon arcade game. Protect an apple tree from
disappearing cats and monkeys, crocodiles and mice lurking under the tree, and
swooping birds and bats, with
apples, tin cans, and pretend stink bombs. Hits reveal silly cartoon reactions,
never injuries.

## Play

Tap a thief, or drag your aim onto one and release. A round lasts 60 seconds;
ammunition is unlimited. Ground animals score 100 points and flying animals
score 150. Every three
consecutive hits increases the multiplier, up to 4x. A miss or an escaped thief
resets it. All three items have the same gameplay balance.

Keyboard: **1/2/3** choose ammo, **Tab** to a target and **Enter** to throw,
**Space** throws at the crosshair when the field is focused, **P** pauses.
Leaving the tab automatically pauses. Sound is optional and off by default; when
enabled, tin cans ring and pretend poop splats on impact. Reduced-motion
settings are respected.

Switch **EN / CS** for full English/Czech localization. Czech is the default
for new visitors; an explicitly saved language choice is remembered.
Consecutive hits show rotating jokes (including 18 Czech combo messages) below
the field, where they cannot cover targets. Apples, cans, and pretend poop have
distinct reactions; poop lands on the animal and cans become silly tin hats.

Each round rotates through six illustrated real-world settings, each with its
own fruit tree: an apple tree in Prague–Troja, a rowan in Pec pod Sněžkou
(Krkonoše), a fig tree by Dubrovnik's walls, a pear tree in the Bohemian
Paradise meadows, an apricot tree in Mikulov, and a coconut palm on Zlatni rat
beach (Brač). These are stylized scenes, not geographic reconstructions. Tree
positions and target layouts change with the setting; crocodiles and mice only
appear on the ground beneath the tree.

Current temperature, conditions, day/night, and wind come from
[Open-Meteo](https://open-meteo.com/) model data for each location's fixed
coordinates. Rain, snow, fog, clouds, and night affect the scene, while wind
moves clouds and leaves and waves animate at the coast. Ambient animation
pauses with the game. Weather is cached for ten minutes and refreshed on
subsequent visits/rounds. No player geolocation is requested. On failure, the UI
explicitly shows unavailable weather and neutral scenery, never invented
current conditions. Open-Meteo's
free noncommercial API has [usage limits and attribution requirements](https://open-meteo.com/en/terms).

## Development

Use Node.js 22.18+ (or 24+).

```powershell
npm ci
npm --prefix api ci
npm run dev
```

Open the localhost URL printed by Vite. Its development-only API persists the
shared record to `.local-data/record.json`, which is gitignored. No Azure
credentials are needed for local play. This file is **not** used in production.

```powershell
npm test
npm run build
npx playwright install chromium webkit
npm run test:e2e
```

Browser tests exercise desktop Chromium, mobile Chromium, and mobile WebKit:
throwing every item, scoring, touch-size layouts, pause/resume, keyboard input,
full rounds, server saves, and save failure/retry. Unit tests cover simulation
rules, validation, and concurrent record updates. Browser tests mock the record
API; verify the real API separately after deployment.

## Server-side record and leaderboard

The shared **orchard record** and top 10 are persisted in Azure Table Storage,
not browser storage. After a qualifying round, the player may enter a public
nickname of up to 20 characters. Zero scores do not qualify; when the top 10
is full, a score must exceed the lowest score, so existing ties keep their
places. The server checks qualification again on submission. Nicknames are
visible to everyone, so players should avoid sharing personal information.
The anonymous API uses managed Azure Functions on Static Web Apps:

| Route | Request | Response |
|---|---|---|
| `GET /api/scores` | None | `{ "best": 1250, "leaderboard": [] }` |
| `POST /api/scores` | `{ "score": 1500 }` | `{ "best": 1500, "leaderboard": [], "qualified": true }` |
| `POST /api/scores` | `{ "score": 1500, "name": "Eva", "submissionId": "0123456789abcdef0123456789abcdef" }` | `{ "best": 1500, "leaderboard": [{ "name": "Eva", "score": 1500 }], "qualified": true }` |

Provision table `orchardrecords` and configure the server-only app setting
`ORCHARD_STORAGE_CONNECTION_STRING`. The existing shared record is retained
when the leaderboard is added; previous scores have no associated names.
Both values share a single row, and conditional ETag writes preserve concurrent
submissions. A random submission ID makes retries idempotent. Invalid scores or
names return 400, conflicting reuse of an ID returns 409, and storage failures
return 503 with a retry action. The player's personal best is separately cached
on their device. No account, analytics, third-party fonts, or external game
assets are required.

This is a casual, anonymous game: score shape/range are checked, but scores are
client-reported, **not cheat-proof**. Do not use the record or leaderboard for
prizes or ranked competition without server-authoritative gameplay and abuse
protection.

## Azure hosting and cost

The intended architecture is **Azure Static Web Apps Free** (static assets,
HTTPS, and managed API) plus one **Standard LRS Azure Storage** account for the
table. No always-on app server, paid Functions plan, SQL/Cosmos database,
Application Insights, or Log Analytics is needed.

Free hosting has service quotas and no SLA. Table storage and transactions are
usage-billed and are **not guaranteed free**, although one score row is tiny.
Public traffic or API abuse can still incur storage transaction charges. Set
Azure Cost Management budget alerts; alerts notify, they do not cap spending.
Consult [current Static Web Apps pricing](https://azure.microsoft.com/pricing/details/app-service/static/)
and [Table Storage pricing](https://azure.microsoft.com/pricing/details/storage/tables/).
Never put Azure secrets in frontend environment variables or source control.

Infrastructure and repeatable provisioning instructions are in
[`infra/README.md`](infra/README.md). The GitHub Actions workflow runs the unit
tests, builds the frontend, and deploys the frontend and API on pushes to
`master` or `ivokubita-orchard-mischief`, or through manual dispatch. The
`AZURE_STATIC_WEB_APPS_API_TOKEN` repository secret is required.
