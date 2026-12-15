#!/bin/sh
# Runs as root on the server, from the unpacked deploy archive (deploy/deploy.sh calls it):
#   sh deploy/remote.sh <version>
# Idempotent: the first run sets the machine up, later runs only add a release and switch to it.
#
#   user + home        /home/joko-time
#   Ruby               /opt/rubies/ruby-<.ruby-version>, built once with ruby-build
#   releases           /home/joko-time/app/releases/<version>, current -> the live one
#   databases          /home/joko-time/app/shared/storage (SQLite), backed up daily to
#                      /home/joko-time/backups (14 days kept)
#   secrets            /etc/joko-time/env (SECRET_KEY_BASE), made on the first run
#   service            systemd unit joko-time: Puma on 127.0.0.1:$PORT
#   Apache             /etc/apache2/joko-time.conf, Included in the :443 virtual host: /time goes to
#                      Puma. The empty folder /time of the DocumentRoot tells jokogames.com's own
#                      Rails app, which takes every other path, to leave this one alone.
#
# A release that fails its health check is rolled back; Apache's config is tested before reload and
# the virtual host restored if the test fails.
set -eu

VERSION=${1:?usage: remote.sh <version>}
NAME=joko-time
PORT=${PORT:-3011}
HOME_DIR=/home/joko-time
APP=/home/joko-time/app
RELEASES=/home/joko-time/app/releases
SHARED=/home/joko-time/app/shared
ETC=/etc/joko-time
ENV_FILE=/etc/joko-time/env
UNIT=/etc/systemd/system/joko-time.service
CONF=/etc/apache2/joko-time.conf
VHOST=${VHOST:-$(readlink -f /etc/apache2/sites-enabled/000-default-le-ssl.conf)}
RUBY_VERSION=$(cat .ruby-version)
RUBY_PREFIX=/opt/rubies/ruby-$RUBY_VERSION
SRC=$(pwd)
WEB_ROOT=${WEB_ROOT:-/var/www/html}

say() { echo "==> $1"; }

# --- machine -----------------------------------------------------------------------------------

id "$NAME" >/dev/null 2>&1 || { say "creating user $NAME"; useradd --system --create-home --home-dir "$HOME_DIR" --shell /usr/sbin/nologin "$NAME"; }
install -d -o "$NAME" -g "$NAME" -m 750 "$APP" "$RELEASES" "$SHARED" "$SHARED/storage" "$SHARED/bundle" "$HOME_DIR/backups"
install -d -o root -g "$NAME" -m 750 "$ETC"

if [ ! -x "$RUBY_PREFIX/bin/ruby" ]; then
    say "installing build tools"
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -q
    apt-get install -y -q git curl build-essential autoconf libssl-dev libyaml-dev zlib1g-dev libffi-dev libgmp-dev sqlite3
    if [ -d /opt/ruby-build ]; then git -C /opt/ruby-build pull -q; else git clone -q https://github.com/rbenv/ruby-build.git /opt/ruby-build; fi
    say "building Ruby $RUBY_VERSION (several minutes, once)"
    /opt/ruby-build/bin/ruby-build "$RUBY_VERSION" "$RUBY_PREFIX"
fi
command -v sqlite3 >/dev/null || apt-get install -y -q sqlite3

# --- secrets -----------------------------------------------------------------------------------

touch "$ENV_FILE"
chown root:"$NAME" "$ENV_FILE"
chmod 640 "$ENV_FILE"
set_env() { # KEY VALUE: replaces or appends KEY="VALUE"
    grep -v "^$1=" "$ENV_FILE" > "$ENV_FILE.new" || true
    printf '%s="%s"\n' "$1" "$2" >> "$ENV_FILE.new"
    chown root:"$NAME" "$ENV_FILE.new"
    chmod 640 "$ENV_FILE.new"
    mv -f "$ENV_FILE.new" "$ENV_FILE"
}
has_env() { grep -q "^$1=" "$ENV_FILE"; }

has_env SECRET_KEY_BASE || { say "making SECRET_KEY_BASE"; set_env SECRET_KEY_BASE "$(openssl rand -hex 64)"; }
set_env RAILS_ENV production
set_env BIND "tcp://127.0.0.1:$PORT"

# --- release -----------------------------------------------------------------------------------

RELEASE="/home/joko-time/app/releases/$VERSION"
say "installing release $VERSION"
rm -rf "/home/joko-time/app/releases/$VERSION"
mkdir -p "$RELEASE"
cp -a "$SRC/." "$RELEASE/"
rm -rf "/home/joko-time/app/releases/$VERSION/storage" "/home/joko-time/app/releases/$VERSION/log" "/home/joko-time/app/releases/$VERSION/tmp"
ln -s "$SHARED/storage" "$RELEASE/storage"
mkdir -p "$RELEASE/log" "$RELEASE/tmp"
chown -R "$NAME:$NAME" "$RELEASE"

as_app() { # runs a command in the release, as the app user, with the app's environment
    runuser -u "$NAME" -- sh -c "cd '$RELEASE' && set -a && . '$ENV_FILE' && set +a && export PATH='$RUBY_PREFIX/bin:/usr/bin:/bin' BUNDLE_DEPLOYMENT=1 BUNDLE_PATH='$SHARED/bundle' BUNDLE_WITHOUT='development:test' && $1"
}
say "bundle install"
as_app "bundle install --quiet"
say "assets, database"
as_app "bin/rails assets:precompile && bin/rails db:prepare"

# --- service -----------------------------------------------------------------------------------

unit_text="[Unit]
Description=jokogames.com/time (Rails)
After=network.target

[Service]
User=$NAME
Group=$NAME
WorkingDirectory=$APP/current
EnvironmentFile=$ENV_FILE
Environment=PATH=$RUBY_PREFIX/bin:/usr/bin:/bin
Environment=BUNDLE_DEPLOYMENT=1
Environment=BUNDLE_PATH=$SHARED/bundle
Environment=BUNDLE_WITHOUT=development:test
ExecStart=$RUBY_PREFIX/bin/bundle exec puma -C config/puma.rb
Restart=on-failure
RestartSec=2
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=read-only
ReadWritePaths=$APP

[Install]
WantedBy=multi-user.target
"
if [ ! -f "$UNIT" ] || [ "$(cat "$UNIT")" != "$(printf '%s' "$unit_text")" ]; then
    say "writing $UNIT"
    printf '%s' "$unit_text" > "$UNIT"
    systemctl daemon-reload
    systemctl enable "$NAME.service"
fi

previous=$(readlink "$APP/current" 2>/dev/null || true)
switch_to() { ln -sfn "$1" "$APP/current.new" && mv -T "$APP/current.new" "$APP/current"; }
switch_to "$RELEASE"
systemctl restart "$NAME.service"

healthy=false
for _ in $(seq 1 30); do
    if curl -fsS -o /dev/null "http://127.0.0.1:$PORT/time/up"; then healthy=true; break; fi
    sleep 1
done
if ! $healthy; then
    journalctl -u "$NAME.service" -n 40 --no-pager >&2
    if [ -n "$previous" ] && [ "$previous" != "$RELEASE" ]; then
        echo "error: release $VERSION is not healthy, back to $previous" >&2
        switch_to "$previous"
        systemctl restart "$NAME.service"
    fi
    exit 1
fi
say "release $VERSION is live"

# --- Apache ------------------------------------------------------------------------------------

conf_text="# jokogames.com/time: the Rails app on 127.0.0.1:$PORT.
ProxyPass /time http://127.0.0.1:$PORT/time
"
install -d "$WEB_ROOT/time"
reload=false
if [ ! -f "$CONF" ] || [ "$(cat "$CONF")" != "$(printf '%s' "$conf_text")" ]; then
    say "writing $CONF"
    printf '%s' "$conf_text" > "$CONF"
    reload=true
fi
for module in proxy proxy_http rewrite headers; do
    if [ ! -e "/etc/apache2/mods-enabled/$module.load" ]; then
        say "enabling Apache module $module"
        a2enmod -q "$module"
        reload=true
    fi
done
backup=
if ! grep -qF "Include $CONF" "$VHOST"; then
    backup="$VHOST.before-$NAME.$(date +%Y%m%d-%H%M%S)"
    say "adding Include to $VHOST (backup: $backup)"
    cp -p "$VHOST" "$backup"
    sed -i "\|</VirtualHost>|i Include $CONF" "$VHOST"
    reload=true
fi
if $reload; then
    if out=$(apache2ctl configtest 2>&1); then
        systemctl reload apache2
        say "Apache reloaded"
    else
        [ -z "$backup" ] || cp -p "$backup" "$VHOST"
        echo "$out" >&2
        echo "error: Apache refused the configuration; virtual host restored" >&2
        exit 1
    fi
fi

# --- backups and cleanup -----------------------------------------------------------------------

install -o "$NAME" -g "$NAME" -m 750 deploy/backup.sh "$HOME_DIR/backup.sh"
printf '27 3 * * * %s %s\n' "$NAME" "$HOME_DIR/backup.sh" > /etc/cron.d/joko-time

# Keep the three newest releases (the live one always stays).
live=$(readlink "$APP/current")
ls -1dt /home/joko-time/app/releases/* | tail -n +4 | while read -r old; do
    case "$old" in
        /home/joko-time/app/releases/?*) [ "$old" = "$live" ] || rm -rf "$old" ;;
    esac
done
say "done"
