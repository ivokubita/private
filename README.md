# Orchard Mischief

A mobile-first, first-person cartoon arcade game. Protect an apple tree from
disappearing cats and swooping birds with apples, tin cans, and pretend stink
bombs. Hits reveal original silly cartoon reaction art, never injuries.

## Play

Tap a thief, or drag your aim onto one and release. A round lasts 60 seconds;
ammunition is unlimited. Cats score 100 points and birds score 150. Every three
consecutive hits increases the multiplier, up to 4x. A miss or an escaped thief
resets it. All three items have the same gameplay balance.

Keyboard: **1/2/3** choose ammo, **Tab** to a target and **Enter** to throw,
**Space** throws at the crosshair when the field is focused, **P** pauses.
Leaving the tab automatically pauses. Sound is optional and off by default.
Reduced-motion settings are respected.

Switch **EN / CS** for full English/Czech localization. Czech is selected
automatically for Czech browsers unless a language preference has been saved.
Consecutive hits show a combo banner with rotating jokes (including 18 Czech
combo messages). Apples, cans, and pretend poop have distinct reaction pictures;
poop visibly lands on the animal and cans become silly tin hats.

Each round rotates through five illustrated real-world settings: Prague–Troja,
Pec pod Sněžkou in the Krkonoše mountains, Dubrovnik's coast, the Bohemian
Paradise meadows, and Mikulov. These are stylized scenes, not geographic
reconstructions. Tree positions and target layouts change with the setting.

Current temperature, conditions, and day/night come from
[Open-Meteo](https://open-meteo.com/) model data for each location's fixed
coordinates. Rain, snow, fog, clouds, and night affect the scene; weather is
cached for ten minutes and refreshed on subsequent visits/rounds. No player
geolocation is requested. On failure, the UI explicitly shows unavailable
weather and neutral scenery, never invented current conditions. Open-Meteo's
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

## Server-side record

The shared **orchard record** is persisted in Azure Table Storage, not browser
storage. The anonymous API uses managed Azure Functions on Static Web Apps:

| Route | Request | Response |
|---|---|---|
| `GET /api/scores` | None | `{ "best": 1250 }` |
| `POST /api/scores` | `{ "score": 1500 }` | `{ "best": 1500 }` |

Provision table `orchardrecords` and configure the server-only app setting
`ORCHARD_STORAGE_CONNECTION_STRING`. The app stores a single record; conditional
ETag writes prevent concurrent submissions from lowering it. Invalid scores
return 400; storage failures return 503 and the game displays a retry action.
The player's personal best is separately cached on their device. No account,
personal information, analytics, third-party fonts, or external game assets.

This is a casual, anonymous game: score shape/range are checked, but scores are
client-reported, **not cheat-proof**. Do not use the record for prizes or ranked
competition without server-authoritative gameplay and abuse protection.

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
