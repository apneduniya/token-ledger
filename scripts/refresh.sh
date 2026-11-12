#!/usr/bin/env bash
# Collect usage on this machine (+ the Mac over SSH when reachable), merge, price, and deploy.
# usage: scripts/refresh.sh [--no-deploy]
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p raw src/data


python3 collector/collect.py --cache raw/collect-state.json --out raw/vps.json

# Mac: optional, keep the last snapshot if it's asleep or offline (mac.sh also backs up its collector state into raw/)
if ! collector/mac.sh "${MAC_HOST:-mac}" raw; then
  echo "mac unreachable, using last snapshot" >&2
fi

RATES="${RATES:-$HOME/.t3/userdata/usage-model-rates.json}"
if [[ ! -s "$RATES" ]]; then
  RATES=raw/rates.json
  curl -fsSL https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json -o "$RATES"
fi
python3 collector/merge.py --rates "$RATES" --out src/data/usage.json raw/vps.json $([[ -s raw/mac.json ]] && echo raw/mac.json)

[[ "${1:-}" == "--no-deploy" ]] && exit 0
vercel deploy --prod --yes >/tmp/token-ledger-deploy.log 2>&1 || { tail -20 /tmp/token-ledger-deploy.log >&2; exit 1; }
tail -1 /tmp/token-ledger-deploy.log
