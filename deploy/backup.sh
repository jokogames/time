#!/bin/sh
# Daily copy of the database of jokogames.com/time, consistent even while the site runs; 14 days kept.
# Installed by deploy/remote.sh as /home/joko-time/backup.sh, run by /etc/cron.d/joko-time.
set -eu
day=$(date +%Y-%m-%d)
mkdir -p "/home/joko-time/backups/$day"
for db in /home/joko-time/app/shared/storage/*.sqlite3; do
    sqlite3 "$db" ".backup '/home/joko-time/backups/$day/$(basename "$db")'"
done
find /home/joko-time/backups -mindepth 1 -maxdepth 1 -type d -mtime +14 -exec rm -rf {} +
