# Windows 11 interactive diagnostic. Use a disposable profile and a trusted
# no-bundle build. Supply hashes and commit from its independent build record.
# .\tests\windows-picker.ps1 -Commit <sha> -DesktopHash <sha256> -BackendHash <sha256>
# Successful stdout is sanitized JSON. Save it outside the checkout.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidatePattern('^[a-fA-F0-9]{40}$')][string]$Commit,
    [Parameter(Mandatory)][ValidatePattern('^[a-fA-F0-9]{64}$')][string]$DesktopHash,
    [Parameter(Mandatory)][ValidatePattern('^[a-fA-F0-9]{64}$')][string]$BackendHash
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$release = Join-Path $root 'src-tauri\target\release'
$desktop = Join-Path $release 'codereview-studio-desktop.exe'
$backend = Join-Path $release 'codereview-backend.exe'

function Assert-Build {
    $head = git -C $root rev-parse HEAD
    if ($LASTEXITCODE -ne 0 -or $head -ne $Commit) { throw 'Unexpected checkout' }
    $changes = git -C $root status --porcelain
    if ($LASTEXITCODE -ne 0 -or $changes) { throw 'Clean checkout required' }
    foreach ($path in @($desktop, $backend)) {
        if (!(Test-Path -LiteralPath $path -PathType Leaf)) { throw 'Missing release executable' }
    }
    if ((Get-FileHash -LiteralPath $desktop -Algorithm SHA256).Hash -ne $DesktopHash -or
        (Get-FileHash -LiteralPath $backend -Algorithm SHA256).Hash -ne $BackendHash) {
        throw 'Executable hash mismatch'
    }
}

function Confirm-Observation([string]$Prompt, [string]$Token) {
    if ((Read-Host "$Prompt Type $Token to confirm") -cne $Token) {
        throw 'Operator did not confirm'
    }
}

function Test-Launch([bool]$CheckPicker) {
    Assert-Build
    $app = Start-Process -FilePath $desktop -WorkingDirectory $release -PassThru
    try {
        $deadline = [DateTime]::UtcNow.AddSeconds(75)
        do {
            Start-Sleep -Milliseconds 250
            $app.Refresh()
            if ($app.HasExited) { throw 'Early desktop exit' }
            if ($app.MainWindowTitle -cmatch '^CRS verified ([1-9][0-9]*)$') {
                $count = [long]$Matches[1]
                break
            }
            if ([DateTime]::UtcNow -gt $deadline) { throw 'Storage readiness timed out' }
        } while ($true)
        $filter = "ParentProcessId = $($app.Id) AND Name = 'codereview-backend.exe'"
        $children = @(Get-CimInstance Win32_Process -Filter $filter)
        if ($children.Count -ne 1) { throw 'Expected one supervised host' }
        $child = Get-Process -Id $children[0].ProcessId
        $null = $child.Handle
        if ($child.Path -ne $backend) { throw 'Unexpected sidecar path' }
        if ($CheckPicker) {
            Confirm-Observation 'Choose folder, cancel the native dialog and verify "Selection cancelled."' 'CANCELLED'
            Confirm-Observation 'Choose folder again, select a disposable local Git repository with a commit, check its HEAD, enter a description and confirm import' 'SELECTED'
        }
        if (!$CheckPicker) { Confirm-Observation 'Verify the project and description were restored.' 'RESTORED' }
        $app.Refresh()
        $current = @(Get-CimInstance Win32_Process -Filter $filter)
        if ($current.Count -ne 1 -or $current[0].ProcessId -ne $child.Id -or $child.HasExited -or
            $app.MainWindowTitle -cne "CRS verified $count") { throw 'Session changed' }
        if (!$app.CloseMainWindow() -or !$app.WaitForExit(15000) -or $app.ExitCode -ne 0) {
            throw 'Desktop shutdown failed'
        }
        if (!$child.WaitForExit(5000) -or $child.ExitCode -ne 0) { throw 'Sidecar shutdown failed' }
        return [ordered]@{
            launchCount = $count
            desktopPid = $app.Id
            sidecarPid = $child.Id
            desktopExit = $app.ExitCode
            sidecarExit = $child.ExitCode
        }
    } finally {
        if (!$app.HasExited) {
            $null = $app.CloseMainWindow()
            Write-Warning 'Check for a remaining desktop or sidecar process before retrying.'
        }
    }
}

Assert-Build
$os = Get-CimInstance Win32_OperatingSystem
if ($os.ProductType -ne 1 -or [int]$os.BuildNumber -lt 22000 -or
    ![Environment]::UserInteractive -or [Console]::IsInputRedirected) {
    throw 'Interactive Windows 11 console required'
}
Confirm-Observation 'Confirm an isolated test profile and trusted diagnostic build.' 'START'
$first = Test-Launch $true
Confirm-Observation 'On the next launch verify the saved project and description before closing.' 'READY'
$second = Test-Launch $false
if ($second.launchCount -ne ($first.launchCount + 1)) { throw 'Unexpected SQLite restart count' }
Assert-Build
[ordered]@{
    scope = 'Windows diagnostic only'
    utc = [DateTime]::UtcNow.ToString('o')
    windowsBuild = $os.BuildNumber
    powershell = $PSVersionTable.PSVersion.ToString()
    commit = $Commit
    desktopSha256 = $DesktopHash
    backendSha256 = $BackendHash
    operatorConfirmed = @('picker cancelled', 'local Git repository imported')
    launches = @($first, $second)
} | ConvertTo-Json -Depth 4
