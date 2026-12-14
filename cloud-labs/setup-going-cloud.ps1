<#
GOING cloud setup. Run once on the PC, from PowerShell, inside your GOING checkout:
    powershell -ExecutionPolicy Bypass -File cloud-labs\setup-going-cloud.ps1
It moves everything that runs on this PC to free cloud services, so the PC can be off:
  1. Creates the private repository daboli69/going-labs and copies your two ensemble labs into it (without .venv).
  2. Stores the token the labs need to publish to GOING as a secret of that repository.
  3. Deploys the Cloudflare Worker (free plan) that keeps the site fresh every 5 minutes and runs the labs twice a day.
  4. Runs the labs once in the cloud and shows the Worker's status.
  5. Offers to turn off the PC's own GOING scheduled tasks.
Nothing secret is written to disk or printed. Re-running it is safe.
#>
param(
  [string]$Going = (Resolve-Path "$PSScriptRoot\.."),
  [string]$Research = (Join-Path $HOME 'OneDrive\Documents\ChatGPT\GOING\research'),
  [string]$Owner = 'daboli69'
)
# Native tools write progress to stderr; check their exit codes instead of letting PowerShell treat that as an error.
$ErrorActionPreference = 'Continue'
function Check($what) { if ($LASTEXITCODE -ne 0) { throw "$what failed (exit $LASTEXITCODE)." } }
function Step($t) { Write-Host "`n== $t" -ForegroundColor Cyan }
function Need($cmd, $hint) { if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) { throw "$cmd is not installed. $hint" } }
function ReadSecret($prompt) {
  $s = Read-Host -AsSecureString $prompt
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}

Step 'Checking tools'
Need git 'Install Git for Windows.'
Need gh 'Install the GitHub CLI (winget install GitHub.cli) and run: gh auth login'
Need npx 'Install Node.js 22 (winget install OpenJS.NodeJS.LTS).'
gh auth status *> $null; Check 'gh auth status (run: gh auth login)'
$labs = @(
  @{ From = Join-Path $Research 'nfl-ensemble-lab'; To = 'labs\nfl-ensemble-lab' },
  @{ From = Join-Path $Research 'NBA ensemble';     To = 'labs\nba-ensemble' }
)
foreach ($l in $labs) { if (-not (Test-Path $l.From)) { throw "Lab folder not found: $($l.From). Pass -Research <folder>." } }

Step '1. Private repository daboli69/going-labs'
$repo = "$Owner/going-labs"
gh repo view $repo 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) { gh repo create $repo --private --description 'GOING ensemble labs (cloud runs)' | Out-Null; Check 'Creating the repository'; Write-Host "Created $repo (private)." }
else { Write-Host "$repo already exists." }
$work = Join-Path $env:TEMP ('going-labs-' + [guid]::NewGuid().ToString('N').Substring(0,8))
gh repo clone $repo $work -- --quiet *> $null
if (-not (Test-Path (Join-Path $work '.git'))) { New-Item -ItemType Directory $work | Out-Null; git -C $work init -q -b main; git -C $work remote add origin "https://github.com/$repo.git" }
Copy-Item -Recurse -Force (Join-Path $Going 'cloud-labs\template\*') $work
Copy-Item -Recurse -Force (Join-Path $Going 'cloud-labs\template\.github') $work
Copy-Item -Force (Join-Path $Going 'cloud-labs\template\.gitignore') $work
foreach ($l in $labs) {
  $dest = Join-Path $work $l.To
  robocopy $l.From $dest /MIR /XD .venv* venv* env site-packages __pycache__ .git node_modules .ipynb_checkpoints .pytest_cache /XF *.pyc *.pyd *.dll /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "Copying $($l.From) failed (robocopy $LASTEXITCODE)." }
}
# The NBA daily refresh script lives outside the lab folder.
$nbaDaily = Join-Path $env:LOCALAPPDATA 'GOING\runtime\nba-daily'
if (Test-Path $nbaDaily) {
  robocopy $nbaDaily (Join-Path $work 'labs\runtime\nba-daily') /MIR /XD __pycache__ .venv* venv* site-packages /XF *.pyc /NFL /NDL /NJH /NJS /NP | Out-Null
  Write-Host 'Copied the NBA daily refresh script.'
}
# Save the schedule and command of every GOING-related Windows task, so each can be rebuilt in the cloud.
$taskDir = Join-Path $work 'pc-tasks'
New-Item -ItemType Directory -Force $taskDir | Out-Null
Get-ScheduledTask | Where-Object { $_.TaskPath -eq '\' -and $_.TaskName -match 'GOING|Ensemble|NFL Lab|GoingLong|mlb|Ladder' } | ForEach-Object {
  $safe = ($_.TaskName -replace '[^\w\- ]', '_')
  Export-ScheduledTask -TaskName $_.TaskName -TaskPath $_.TaskPath | Set-Content -Encoding UTF8 (Join-Path $taskDir "$safe.xml")
}
Write-Host "Saved $((Get-ChildItem $taskDir).Count) task definitions to pc-tasks/."
$big = Get-ChildItem -Recurse -File (Join-Path $work 'labs') | Where-Object { $_.Length -gt 95MB }
if ($big) {
  # GitHub rejects files over 100 MB. Leave them out, list them, and keep going.
  $list = Join-Path $work 'labs\LARGE_FILES_NOT_UPLOADED.txt'
  foreach ($f in $big) {
    $rel = $f.FullName.Substring($work.Length + 1)
    Write-Host "Left out (over 95 MB): $rel" -ForegroundColor Yellow
    Add-Content $list "$rel  ($([math]::Round($f.Length / 1MB)) MB)"
    Remove-Item $f.FullName -Force
  }
}
$size = [math]::Round(((Get-ChildItem -Recurse -File (Join-Path $work 'labs') | Measure-Object Length -Sum).Sum / 1MB), 1)
Write-Host "Labs copied: $size MB."
git -C $work add -A
git -C $work -c user.name="GOING setup" -c user.email="$Owner@users.noreply.github.com" commit -q -m "Labs snapshot $(Get-Date -Format s)" 2>$null
git -C $work push -q -u origin HEAD:main; Check 'Pushing the labs'
Write-Host "Pushed the labs to $repo."

Step '2. Token the labs use to publish to GOING'
Write-Host @"
Create a fine-grained token at https://github.com/settings/personal-access-tokens/new
  Name: GOING model publisher     Expiration: your choice (a year is fine; repeat this step when it expires)
  Repository access: Only select repositories -> $Owner/GOING
  Permissions: Contents = Read and write, Actions = Read and write
"@
Start-Process 'https://github.com/settings/personal-access-tokens/new'
$t1 = ReadSecret 'Paste the GOING model publisher token'
gh secret set GOING_PUSH_TOKEN -R $repo --body $t1; Check 'Saving GOING_PUSH_TOKEN'
Remove-Variable t1
$bdl = ReadSecret 'If the labs use BALLDONTLIE, paste its API key (or press Enter to skip)'
if ($bdl) { gh secret set BALLDONTLIE_API_KEY -R $repo --body $bdl; Check 'Saving BALLDONTLIE_API_KEY' }
Remove-Variable bdl

Step '3. Cloudflare Worker (free plan)'
git -C $Going fetch -q origin main claude/infra-reliability *> $null
$ref = 'origin/main'
git -C $Going cat-file -e "${ref}:workers/freshness-watch/index.mjs" *> $null
if ($LASTEXITCODE -ne 0) { $ref = 'origin/claude/infra-reliability' }
$tree = Join-Path $env:TEMP ('going-worker-' + [guid]::NewGuid().ToString('N').Substring(0,8))
git -C $Going worktree add -q --detach $tree $ref
Push-Location (Join-Path $tree 'workers\freshness-watch')
try {
  Write-Host 'A browser window opens to sign in to Cloudflare (create a free account if you have none).'
  npx --yes wrangler@4 login; Check 'Cloudflare sign-in'
  $deploy = npx --yes wrangler@4 deploy --var ENABLED:true 2>&1 | Tee-Object -Variable deployOut; Check 'Deploying the Worker'
  $url = ($deployOut | Out-String | Select-String -Pattern 'https://\S+workers\.dev').Matches.Value | Select-Object -First 1
  Write-Host @"
Create a second fine-grained token at https://github.com/settings/personal-access-tokens/new
  Name: GOING Cloudflare scheduler
  Repository access: Only select repositories -> $Owner/GOING and $Owner/going-labs
  Permissions: Actions = Read and write (nothing else)
"@
  Start-Process 'https://github.com/settings/personal-access-tokens/new'
  Write-Host 'Wrangler now asks for the secret value: paste the GOING Cloudflare scheduler token there.'
  npx --yes wrangler@4 secret put GITHUB_TOKEN; Check 'Saving the Worker token'
} finally { Pop-Location; git -C $Going worktree remove --force $tree }

Step '4. First cloud run'
gh workflow run publish-models.yml -R $repo; Check 'Starting the labs workflow'
Write-Host "Labs run started: https://github.com/$repo/actions"
if ($url) { Write-Host "Worker status (read-only): $url"; Start-Process $url }
else { Write-Host 'Worker status: Cloudflare dashboard -> Workers -> going-freshness-watch -> its workers.dev URL.' }

Step '5. PC tasks'
Write-Host 'Leave the PC tasks on for now. They are turned off once the cloud versions are built and checked.'
Write-Host "`nDone. Check the labs run finished green, then the site updates without this PC." -ForegroundColor Green
