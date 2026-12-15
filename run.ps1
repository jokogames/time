# Time: runs the site on http://127.0.0.1:3000/time, in release unless told otherwise. Linux and
# macOS: run.sh.
#
#   ./run.ps1                      the site as in production, with a database of its own
#   ./run.ps1 -Debug               the development server: code reloaded at each request
#   ./run.ps1 -Debug -Port 3001    the same on another port
#   ./run.ps1 -Test                the tests
#   ./run.ps1 -Check               RuboCop, Brakeman and the audits of the CI
#
# Options, the same in every Joko Games project:
#   -Release       Rails' production environment, without HTTPS (the default)
#   -Debug         Rails' development environment
#   -Test          run the tests and stop; the rest of the line goes to them:
#                  ./run.ps1 -Test test/models
#   -Check         run the checks of the CI and stop
#   -Build         install the gems, prepare the database and the assets, and stop
#   -SkipBuild     start at once, with what is already prepared
#   -Port N        listen on port N
#   -Jobs N        install the gems with N jobs at most, to spare the machine
#   -Help          this text
#
# Anything else goes to `rails server`.

# No param() block on purpose, as in the other projects: the options are picked out of $args.
$ErrorActionPreference = 'Stop'

$release = $true
$test = $false
$check = $false
$buildOnly = $false
$skipBuild = $false
$port = 3000
$jobs = 0
$rest = @()

function Read-Number($name, $value) {
    if ("$value" -notmatch '^[1-9][0-9]*$') { throw "$name needs a number" }
    return [int]$value
}

for ($i = 0; $i -lt $args.Count; $i++) {
    $arg = $args[$i]
    # -SkipBuild and --skip-build are the same option.
    $name = if ("$arg" -match '^--?([A-Za-z][A-Za-z-]*)$') { $Matches[1].Replace('-', '').ToLower() } else { '' }
    switch -Exact ($name) {
        'release'   { $release = $true }
        'debug'     { $release = $false }
        'test'      { $test = $true }
        'check'     { $check = $true }
        'build'     { $buildOnly = $true }
        'skipbuild' { $skipBuild = $true }
        'port'      { $i++; $port = Read-Number $arg $args[$i] }
        'jobs'      { $i++; $jobs = Read-Number $arg $args[$i] }
        { $_ -in 'help', 'h' } {
            foreach ($line in Get-Content $PSCommandPath) {
                if ($line -notmatch '^#') { break }
                $line -replace '^# ?', ''
            }
            exit 0
        }
        default {
            if ("$arg" -match '^-[A-Za-z]{2}') { throw "unknown option $arg (-Help lists them)" }
            $rest += $arg
        }
    }
}

function Invoke-Ruby {
    Write-Host "==> $args" -ForegroundColor Cyan
    & ruby @args
    if ($LASTEXITCODE -ne 0) { throw "$args failed" }
}

# Assets prepared for a release would hide the live ones from development and the tests.
function Clear-Assets {
    if (Test-Path public/time/assets) { Invoke-Ruby bin/rails assets:clobber }
}

$settings = @{}
if ($jobs) { $settings.BUNDLE_JOBS = "$jobs" }
if ($test) { $settings.RAILS_ENV = 'test' }
elseif ($release) {
    $settings.RAILS_ENV = 'production'
    $settings.JOKO_LOCAL = '1'
    $settings.SECRET_KEY_BASE_DUMMY = '1'
}
else { $settings.RAILS_ENV = 'development' }
if (-not $test) { $settings.PORT = "$port" }

# The caller's environment is put back at the end.
$before = @{}
foreach ($key in $settings.Keys) { $before[$key] = [Environment]::GetEnvironmentVariable($key) }
Push-Location $PSScriptRoot
try {
    foreach ($key in $settings.Keys) { [Environment]::SetEnvironmentVariable($key, $settings[$key]) }

    if (-not $skipBuild) {
        & bundle check | Out-Null
        if ($LASTEXITCODE -ne 0) {
            Write-Host '==> bundle install' -ForegroundColor Cyan
            & bundle install
            if ($LASTEXITCODE -ne 0) { throw 'bundle install failed' }
        }
    }

    if ($check -or $test) {
        if ($check) {
            Invoke-Ruby bin/rubocop
            Invoke-Ruby bin/brakeman --no-pager
            Invoke-Ruby bin/bundler-audit
            Invoke-Ruby bin/importmap audit
        }
        if ($test) {
            Clear-Assets
            if (-not $skipBuild) { Invoke-Ruby bin/rails db:test:prepare }
            Invoke-Ruby bin/rails test @rest
        }
        return
    }

    if (-not $release) { Clear-Assets }
    if (-not $skipBuild) {
        Invoke-Ruby bin/rails db:prepare
        if ($release) { Invoke-Ruby bin/rails assets:precompile }
    }
    if ($buildOnly) { return }
    Write-Host "==> http://127.0.0.1:$port/time (Ctrl+C to stop)" -ForegroundColor Cyan
    & ruby bin/rails server -b 127.0.0.1 @rest
    exit $LASTEXITCODE
}
finally {
    foreach ($key in $before.Keys) { [Environment]::SetEnvironmentVariable($key, $before[$key]) }
    Pop-Location
}
