#!/usr/bin/env bash
# Collect on the second machine over SSH and keep a copy of its collector state here.
# The state is the long-term record (Claude Code deletes logs after 30 days), and the Mac's
# ~/.cache isn't backed up, so it is pulled into RAW after every run and pushed back if it goes missing.
#
# usage: collector/mac.sh HOST RAW_DIR      (extra ssh options via SSH_OPTS)
# writes RAW_DIR/mac.json and RAW_DIR/mac-collect-state.json; exits non-zero if the host is unreachable
set -euo pipefail
host=$1 raw=$2
here=$(cd "$(dirname "$0")" && pwd)
ssh_=(ssh -o BatchMode=yes -o ConnectTimeout=8 ${SSH_OPTS:-})
state='~/.cache/token-ledger/collect-state.json'
backup="$raw/mac-collect-state.json"

rc=0
"${ssh_[@]}" "$host" "mkdir -p ~/.cache/token-ledger && test -s $state" || rc=$?
if [[ $rc -eq 1 && -s $backup ]]; then
  "${ssh_[@]}" "$host" "cat > $state" <"$backup"   # state lost on the Mac: restore it before collecting
elif [[ $rc -ne 0 && $rc -ne 1 ]]; then
  exit "$rc"                                       # unreachable
fi

"${ssh_[@]}" "$host" "python3 - --cache $state" <"$here/collect.py" >"$raw/mac.json.tmp"
mv "$raw/mac.json.tmp" "$raw/mac.json"

"${ssh_[@]}" "$host" "cat $state" >"$backup.tmp"
if python3 -c 'import json,sys; json.load(open(sys.argv[1]))' "$backup.tmp" 2>/dev/null; then
  mv "$backup.tmp" "$backup"
else
  rm -f "$backup.tmp"
fi
