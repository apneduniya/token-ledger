#!/usr/bin/env bash
# Install or update the collector runtime on the VPS: ~/apps/token-ledger + user systemd units.
# The repo is the source of truth; this copies the collector there, so ~/projects/tokens can be deleted.
# usage: scripts/install-runtime.sh            (run from a checkout; safe to re-run after changes)
set -euo pipefail
cd "$(dirname "$0")/.."
DEST="$HOME/apps/token-ledger"
UNITS="$HOME/.config/systemd/user"
mkdir -p "$DEST/collector" "$DEST/raw" "$UNITS"
install -m 644 collector/collect.py collector/merge.py collector/serve.py "$DEST/collector/"
install -m 755 collector/mac.sh "$DEST/collector/"

# secrets: LEDGER_API_TOKEN (+ LEDGER_API_URL) from Infisical, folder /token-ledger, prod
if [[ ! -s "$DEST/.env" ]]; then
  umask 077
  infisical export --format=dotenv --path=/token-ledger --env=prod \
    --projectId="$(python3 -c 'import json;print(json.load(open(".infisical.json"))["workspaceId"])')" --silent >"$DEST/.env"
  grep -q '^LEDGER_API_TOKEN=' "$DEST/.env" || { echo "no LEDGER_API_TOKEN from Infisical (run: infisical login)" >&2; rm -f "$DEST/.env"; exit 1; }
fi
chmod 600 "$DEST/.env"

install -m 644 deploy/token-ledger-api.service deploy/token-ledger-collect.service deploy/token-ledger-collect.timer "$UNITS/"
systemctl --user daemon-reload
systemctl --user enable -q --now token-ledger-api.service token-ledger-collect.timer
systemctl --user restart token-ledger-api.service
echo "installed to $DEST"
