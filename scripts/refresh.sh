#!/usr/bin/env bash
# Collect usage on this machine (+ the Mac over SSH when reachable), merge, price, and deploy.
# usage: scripts/refresh.sh [--no-deploy]
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p raw src/data

python3 collector/collect.py --out raw/vps.json

# Mac: optional, keep the last snapshot if it's asleep or offline
if [[ -n "${MAC_HOST:-mac}" ]] && ssh -o ConnectTimeout=6 -o BatchMode=yes "${MAC_HOST:-mac}" true 2>/dev/null; then
  scp -q collector/collect.py "${MAC_HOST:-mac}":/tmp/token-ledger-collect.py
  if ssh "${MAC_HOST:-mac}" 'python3 /tmp/token-ledger-collect.py --out /tmp/token-ledger-mac.json; s=$?; rm -f /tmp/token-ledger-collect.py; exit $s'; then
    scp -q "${MAC_HOST:-mac}":/tmp/token-ledger-mac.json raw/mac.json.tmp && mv raw/mac.json.tmp raw/mac.json
    ssh "${MAC_HOST:-mac}" rm -f /tmp/token-ledger-mac.json
  fi
else
  echo "mac unreachable, using last snapshot" >&2
fi

RATES="${RATES:-$HOME/.t3/userdata/usage-model-rates.json}"
if [[ ! -s "$RATES" ]]; then
  RATES=raw/rates.json
  curl -fsSL https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json -o "$RATES"
fi
python3 collector/merge.py --rates "$RATES" --out src/data/usage.json raw/*.json

[[ "${1:-}" == "--no-deploy" ]] && exit 0
vercel deploy --prod --yes >/tmp/token-ledger-deploy.log 2>&1 || { tail -20 /tmp/token-ledger-deploy.log >&2; exit 1; }
tail -1 /tmp/token-ledger-deploy.log
