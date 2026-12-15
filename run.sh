#!/usr/bin/env bash
# Time: runs the site on http://127.0.0.1:3000/time, in release unless told otherwise. Windows:
# run.ps1.
#
#   ./run.sh                       the site as in production, with a database of its own
#   ./run.sh --debug               the development server: code reloaded at each request
#   ./run.sh --debug --port 3001   the same on another port
#   ./run.sh --test                the tests
#   ./run.sh --check               RuboCop, Brakeman and the audits of the CI
#
# Options, the same in every Joko Games project:
#   --release       Rails' production environment, without HTTPS (the default)
#   --debug         Rails' development environment
#   --test          run the tests and stop; the rest of the line goes to them:
#                   ./run.sh --test test/models
#   --check         run the checks of the CI and stop
#   --build         install the gems, prepare the database and the assets, and stop
#   --skip-build    start at once, with what is already prepared
#   --port N        listen on port N
#   --jobs N        install the gems with N jobs at most, to spare the machine
#   --help          this text
#
# Anything else goes to `rails server`.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

release=true
test=false
check=false
build_only=false
skip_build=false
port=3000
jobs=
rest=()

die() { echo "error: $*" >&2; exit 1; }
say() { printf '\033[36m==> %s\033[0m\n' "$*"; }
number() { [[ "${2-}" =~ ^[1-9][0-9]*$ ]] || die "$1 needs a number"; }

while (($#)); do
    case "$1" in
        --release) release=true ;;
        --debug) release=false ;;
        --test) test=true ;;
        --check) check=true ;;
        --build) build_only=true ;;
        --skip-build) skip_build=true ;;
        --port) number "$@"; port=$2; shift ;;
        --jobs) number "$@"; jobs=$2; shift ;;
        -h | --help) awk 'NR > 1 { if (!/^#/) exit; sub(/^# ?/, ""); print }' "$(basename "${BASH_SOURCE[0]}")"; exit 0 ;;
        *) rest+=("$1") ;;
    esac
    shift
done

if [[ -n "$jobs" ]]; then export BUNDLE_JOBS=$jobs; fi
if $test; then
    export RAILS_ENV=test
elif $release; then
    export RAILS_ENV=production JOKO_LOCAL=1 SECRET_KEY_BASE_DUMMY=1
else
    export RAILS_ENV=development
fi
if ! $test; then export PORT=$port; fi

run_ruby() { say "$*"; ruby "$@"; }

# Assets prepared for a release would hide the live ones from development and the tests.
clear_assets() { if [[ -d public/time/assets ]]; then run_ruby bin/rails assets:clobber; fi; }

if ! $skip_build; then bundle check >/dev/null || { say 'bundle install'; bundle install; }; fi

if $check || $test; then
    if $check; then
        run_ruby bin/rubocop
        run_ruby bin/brakeman --no-pager
        run_ruby bin/bundler-audit
        run_ruby bin/importmap audit
    fi
    if $test; then
        clear_assets
        if ! $skip_build; then run_ruby bin/rails db:test:prepare; fi
        # The odd expansion, here and below, keeps bash 3 (macOS) quiet about an empty array.
        run_ruby bin/rails test ${rest[@]+"${rest[@]}"}
    fi
    exit 0
fi

if ! $release; then clear_assets; fi
if ! $skip_build; then
    run_ruby bin/rails db:prepare
    if $release; then run_ruby bin/rails assets:precompile; fi
fi
if $build_only; then exit 0; fi
say "http://127.0.0.1:$port/time (Ctrl+C to stop)"
exec ruby bin/rails server -b 127.0.0.1 ${rest[@]+"${rest[@]}"}
