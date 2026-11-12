#!/usr/bin/env python3
"""Aggregate local Claude Code and Codex logs into hourly token totals.

Output contains only: hour bucket, provider, model, token counts, request
counts and per-day session counts. No paths, project names, prompts or ids
leave this script.

usage: collect.py [--tz-offset-min 330] [--out FILE] [--cache STATE.json]
The cache holds only offsets and per-message token counts, never content.
"""
import argparse, glob, hashlib, json, os, sys
from collections import defaultdict
from datetime import datetime, timedelta, timezone

HOME = os.path.expanduser("~")
CACHE_VERSION = 1
FINE_HOURS = 49  # 24h window + the previous 24h it is compared with, + slack


def parse_ts(s):
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00"))
    except Exception:
        return None


class Agg:
    def __init__(self, tz):
        self.tz = tz
        self.fine_from = datetime.now(timezone.utc) - timedelta(hours=FINE_HOURS)
        self.rows = defaultdict(lambda: [0, 0, 0, 0, 0, 0, 0])  # in, cacheRead, cacheWrite5m, cacheWrite1h, out, reasoning, requests
        self.sessions = defaultdict(set)  # (hour, provider) -> hashed session ids

    def add(self, ts, provider, model, session, inp, cr, cw5, cw1h, out, rsn):
        local = ts.astimezone(self.tz)
        hour = local.strftime("%Y-%m-%dT%H")
        if ts >= self.fine_from:  # recent usage in 10-minute buckets so "last 24 hours" can cut at the right time
            hour += f":{local.minute // 10 * 10:02d}"
        r = self.rows[(hour, provider, model or "unknown")]
        r[0] += inp; r[1] += cr; r[2] += cw5; r[3] += cw1h; r[4] += out; r[5] += rsn; r[6] += 1
        if session:
            self.sessions[(hour, provider)].add(hashlib.sha1(session.encode()).hexdigest()[:12])


def _scan(path, entry, handle):
    """Feed lines appended since the last scan to handle(line, state); keep offsets in entry."""
    try:
        st = os.stat(path)
    except OSError:
        return None
    if entry and entry.get("ino") == st.st_ino and entry.get("off", 0) <= st.st_size and entry.get("size", 0) <= st.st_size:
        if entry["size"] == st.st_size and entry.get("mtime") == st.st_mtime:
            return entry  # unchanged
    else:
        entry = None
    if entry is None:
        entry = {"ino": st.st_ino, "off": 0, "recs": {}, "state": {}}
    try:
        fh = open(path, "rb")
    except OSError:
        return None
    with fh:
        fh.seek(entry["off"])
        buf = fh.read()
    cut = buf.rfind(b"\n") + 1  # leave a partial last line for next time
    for raw in buf[:cut].splitlines():
        handle(raw.decode("utf-8", "replace"), entry)
    entry["off"] += cut
    entry["size"], entry["mtime"] = st.st_size, st.st_mtime
    return entry


def _claude_line(line, entry):
    if '"usage"' not in line or '"assistant"' not in line:
        return
    try:
        d = json.loads(line)
    except Exception:
        return
    if d.get("type") != "assistant":
        return
    m = d.get("message") or {}
    u = m.get("usage")
    model = m.get("model")
    if not u or model == "<synthetic>":
        return
    if not parse_ts(d.get("timestamp", "")):
        return
    cc = u.get("cache_creation") or {}
    cw_total = u.get("cache_creation_input_tokens") or 0
    cw1h = cc.get("ephemeral_1h_input_tokens") or 0
    rec = [d["timestamp"], model, d.get("sessionId"), u.get("input_tokens") or 0,
           u.get("cache_read_input_tokens") or 0, max(cw_total - cw1h, 0), cw1h,
           u.get("output_tokens") or 0,
           ((u.get("output_tokens_details") or {}).get("thinking_tokens")) or 0]
    if m.get("id"):
        key = f"{m['id']}|{d.get('requestId')}"
    else:
        n = entry["state"].get("anon", 0) + 1
        entry["state"]["anon"] = n
        key = f"anon|{n}"
    prev = entry["recs"].get(key)
    if prev is None or sum(rec[3:8]) > sum(prev[3:8]):
        entry["recs"][key] = rec


def _codex_line(line, entry):
    if '"token_count"' not in line and '"turn_context"' not in line and '"session_meta"' not in line:
        return
    try:
        d = json.loads(line)
    except Exception:
        return
    st = entry["state"]
    t, p = d.get("type"), d.get("payload") or {}
    if t == "session_meta":
        st["session"] = p.get("id") or p.get("session_id")
    elif t == "turn_context":
        st["model"] = p.get("model") or st.get("model")
    elif t == "event_msg" and p.get("type") == "token_count":
        info = p.get("info")
        if not info:
            return
        tot = (info.get("total_token_usage") or {}).get("total_tokens")
        if tot is not None and tot == st.get("last_total"):
            return  # duplicate emission
        st["last_total"] = tot
        lu = info.get("last_token_usage") or {}
        if not parse_ts(d.get("timestamp", "")):
            return
        inp = lu.get("input_tokens") or 0
        cached = lu.get("cached_input_tokens") or 0
        cw = lu.get("cache_write_input_tokens") or 0
        n = len(entry["recs"])
        entry["recs"][str(n)] = [d["timestamp"], st.get("model"), st.get("session"), max(inp - cached - cw, 0), cached, cw, 0,
                                 lu.get("output_tokens") or 0, lu.get("reasoning_output_tokens") or 0]


def collect(agg, root, provider, cache):
    handle = _claude_line if provider == "claude" else _codex_line
    files = cache.setdefault(provider, {})
    seen = set()
    for path in glob.iglob(os.path.join(root, "**", "*.jsonl"), recursive=True):
        seen.add(path)
        prev = files.get(path)
        if prev and prev.get("gone"):
            prev = None  # same path came back: rescan it
        e = _scan(path, prev, handle)
        if e is None:
            files.pop(path, None)
        else:
            files[path] = e
    # Claude Code deletes transcripts after cleanupPeriodDays (30 by default). Keep what we already counted from
    # a deleted log so history survives; with --cache this file is the long-term record.
    for gone in set(files) - seen:
        files[gone]["gone"] = True
    if provider == "claude":
        best = {}  # a message is logged once per content block and may repeat across files; keep the most complete usage
        for path, e in files.items():
            for key, rec in e["recs"].items():
                k = (path, key) if key.startswith("anon|") else key
                prev = best.get(k)
                if prev is None or sum(rec[3:8]) > sum(prev[3:8]):
                    best[k] = rec
        recs = best.values()
    else:
        recs = (r for e in files.values() for r in e["recs"].values())
    for ts, model, session, *nums in recs:
        agg.add(parse_ts(ts), provider, model, session, *nums)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tz-offset-min", type=int, default=330)
    ap.add_argument("--out", default="-")
    ap.add_argument("--cache", help="state file; later runs only read bytes appended since the last one")
    a = ap.parse_args()
    agg = Agg(timezone(timedelta(minutes=a.tz_offset_min)))
    cache = {}
    if a.cache:
        try:
            with open(a.cache) as f:
                cache = json.load(f)
            if cache.get("v") != CACHE_VERSION:
                cache = {}
        except (OSError, ValueError):
            cache = {}
    cache["v"] = CACHE_VERSION
    collect(agg, os.path.join(HOME, ".claude", "projects"), "claude", cache)
    collect(agg, os.path.join(HOME, ".codex", "sessions"), "codex", cache)
    if a.cache:
        os.makedirs(os.path.dirname(os.path.abspath(a.cache)), exist_ok=True)
        tmp = a.cache + ".tmp"
        with open(tmp, "w") as f:
            json.dump(cache, f, separators=(",", ":"))
        os.replace(tmp, a.cache)
    out = {
        "version": 1,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "tzOffsetMin": a.tz_offset_min,
        "fields": ["hour", "provider", "model", "input", "cacheRead", "cacheWrite5m", "cacheWrite1h", "output", "reasoning", "requests"],
        "rows": [[h, p, m, *v] for (h, p, m), v in sorted(agg.rows.items())],
        "sessions": [[hour, p, sorted(s)] for (hour, p), s in sorted(agg.sessions.items())],  # hourly, so a rolling 24h count is exact
    }
    data = json.dumps(out, separators=(",", ":"))
    if a.out == "-":
        sys.stdout.write(data)
    else:
        with open(a.out, "w") as f:
            f.write(data)


if __name__ == "__main__":
    main()
