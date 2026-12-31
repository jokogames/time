#!/usr/bin/env bash
# One-time setup, run by hand from Git Bash: gives the CI of jokogames/time-utilities a deploy key of
# its own and its secrets. Needs gh (logged in) and SSH access to root@jokogames.com with your usual key.
#
#   bash deploy/setup-ci.sh
set -euo pipefail

REPO=jokogames/time-utilities
HOST=jokogames.com
KEY="$HOME/.ssh/joko-time-ci"

if [ ! -f "$KEY" ]; then
    echo "==> making the deploy key $KEY"
    ssh-keygen -q -t ed25519 -N "" -C "joko-time-ci" -f "$KEY"
fi
pub=$(cat "$KEY.pub")
echo "==> allowing it on root@$HOST"
# /root/.ssh/instance_keys is the file Scaleway's scw-fetch-ssh-keys merges back
# into authorized_keys when it regenerates it (at boot): keys only in
# authorized_keys get dropped then.
ssh "root@$HOST" "install -d -m 700 /root/.ssh \
    && touch /root/.ssh/authorized_keys /root/.ssh/instance_keys \
    && (grep -qxF '$pub' /root/.ssh/instance_keys || echo '$pub' >> /root/.ssh/instance_keys) \
    && (grep -qxF '$pub' /root/.ssh/authorized_keys || echo '$pub' >> /root/.ssh/authorized_keys)"

echo "==> GitHub secrets of $REPO"
gh secret set DEPLOY_HOST --repo "$REPO" --body "$HOST"
gh secret set DEPLOY_USER --repo "$REPO" --body root
gh secret set DEPLOY_SSH_KEY --repo "$REPO" < "$KEY"

echo "==> done: the next v* tag deploys"
