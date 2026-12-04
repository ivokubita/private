[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [string] $AzureConfigDirectory,
    [string] $ResourceGroup = 'rg-orchard-game',
    [string] $AppName = 'orchard-game',
    [string] $Location = 'westeurope',
    [switch] $SetGitHubSecret
)

$ErrorActionPreference = 'Stop'
$subscription = 'e9a3893b-3166-486e-a959-0b431900ff50'
$env:AZURE_CONFIG_DIR = [System.IO.Path]::GetFullPath($AzureConfigDirectory)

function Invoke-Azure {
    param([string[]] $Arguments)
    $result = & az @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "Azure CLI command failed: az $($Arguments[0]) $($Arguments[1])"
    }
    return $result
}

$account = Invoke-Azure -Arguments @(
    'account', 'show', '--subscription', $subscription, '--output', 'json'
) | ConvertFrom-Json
if ($account.id -ne $subscription -or $account.state -ne 'Enabled') {
    throw "Sign in to the enabled deployment subscription using this isolated Azure CLI directory."
}

Invoke-Azure -Arguments @(
    'group', 'create', '--subscription', $subscription,
    '--name', $ResourceGroup, '--location', $Location,
    '--tags', 'application=orchard-game', '--output', 'none'
)

$deployment = Invoke-Azure -Arguments @(
    'deployment', 'group', 'create', '--subscription', $subscription,
    '--resource-group', $ResourceGroup, '--name', 'orchard-environment',
    '--template-file', (Join-Path $PSScriptRoot 'azuredeploy.json'),
    '--parameters', "location=$Location", "appName=$AppName",
    '--query', 'properties.outputs', '--output', 'json'
) | ConvertFrom-Json

if ($SetGitHubSecret) {
    $token = Invoke-Azure -Arguments @(
        'staticwebapp', 'secrets', 'list', '--subscription', $subscription,
        '--resource-group', $ResourceGroup, '--name', $AppName,
        '--query', 'properties.apiKey', '--output', 'tsv'
    )
    if ([string]::IsNullOrWhiteSpace($token)) {
        throw 'Azure returned an empty deployment token.'
    }
    try {
        $token | & gh secret set AZURE_STATIC_WEB_APPS_API_TOKEN --repo ivokubita/private
        if ($LASTEXITCODE -ne 0) {
            throw 'Could not save the GitHub Actions deployment secret.'
        }
    }
    finally {
        $token = $null
    }
}

[pscustomobject]@{
    Subscription = $subscription
    ResourceGroup = $ResourceGroup
    AppName = $deployment.staticWebAppName.value
    Url = $deployment.url.value
    StorageAccount = $deployment.storageAccountName.value
    Table = 'orchardrecords'
    AzureConfigDirectory = $env:AZURE_CONFIG_DIR
}
