# Orchard deployment

The app uses Azure Static Web Apps **Free**, including its managed HTTP Functions
API (Node.js 22), plus a **Standard_LRS StorageV2** account containing the
`orchardrecords` table. There is no separate paid Functions plan, database,
Application Insights, or Log Analytics workspace.

Static hosting has no fixed charge on this plan, subject to Free-plan quotas and
without an SLA. Table storage capacity and requests are metered: costs should be
very small for one shared score, but are not guaranteed to be zero. Public API
traffic can generate storage transactions. No automatic paid upgrade is configured.

## Provision

Use an isolated Azure CLI profile, never another session's default profile:

```powershell
$profilePath = Join-Path $env:LOCALAPPDATA 'OrchardAzure'
$env:AZURE_CONFIG_DIR = $profilePath
az login --use-device-code --output none
.\infra\provision.ps1 -AzureConfigDirectory $profilePath -SetGitHubSecret
```

Sign in with access to subscription `e9a3893b-3166-486e-a959-0b431900ff50`.
The script pins every resource operation to that subscription and refuses to
proceed without access. It creates `rg-orchard-game` in `westeurope`, the
`orchard-game` static web app, and a deterministically named storage account.
The ARM template provisions the table and configures
`ORCHARD_STORAGE_CONNECTION_STRING` as a **server-only** API application setting.
Never put this setting in a `VITE_` variable, source file, or workflow log.

`-SetGitHubSecret` requires `gh` access to `ivokubita/private` and saves the static
web app deployment token as `AZURE_STATIC_WEB_APPS_API_TOKEN` through standard
input. The script does not print either credential. Do not enable shell tracing
or Azure CLI debug output around credential operations.

The template's app settings resource owns the complete app settings collection;
add any future settings to the template before reprovisioning. Do not delete the
storage account when redeploying: that would erase the shared record.

## Deploy source

`.github/workflows/deploy-orchard.yml` deploys the current branch to the production
environment on manual dispatch, or on pushes to `master` and
`ivokubita-orchard-mischief`. Both push branches target the same production site;
whichever deploys last becomes live. There are no pull-request preview uploads.
The workflow builds the root Vite app with Node.js 22 and uploads `dist` with the
managed Functions source from `api`. Azure's API build installs its dependencies.
Keep `apiRuntime: node:22` in `public/staticwebapp.config.json`.

After deployment, verify the site and `GET /api/scores`, then submit a valid score
with `POST /api/scores` and verify persistence with another GET. Provisioning alone
does not upload application code.

References: [Free plan features](https://learn.microsoft.com/azure/static-web-apps/plans),
[managed API runtimes](https://learn.microsoft.com/azure/static-web-apps/languages-runtimes).
