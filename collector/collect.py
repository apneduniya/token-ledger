#!/usr/bin/env python3
"""Aggregate local Claude Code and Codex logs into hourly token totals.

Output contains only: hour bucket, provider, model, token counts, request
counts and per-day session counts. No paths, project names, prompts or ids
leave this script.

usage: collect.py [--tz-offset-min 330] [--out FILE]
"""
import argparse, glob, hashlib, json, os, sys
from collections import defaultdict
from datetime import datetime, timedelta, timezone

HOME = os.path.expanduser("~")


def parse_ts(s):
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00"))
    except Exception:
        return None


class Agg:
    def __init__(self, tz):
        self.tz = tz
        self.rows = defaultdict(lambda: [0, 0, 0, 0, 0, 0, 0])  # in, cacheRead, cacheWrite5m, cacheWrite1h, out, reasoning, requests
        self.sessions = defaultdict(set)  # (day, provider) -> hashed session ids

    def add(self, ts, provider, model, session, inp, cr, cw5, cw1h, out, rsn):
        local = ts.astimezone(self.tz)
        hour = local.strftime("%Y-%m-%dT%H")
        r = self.rows[(hour, provider, model or "unknown")]
        r[0] += inp; r[1] += cr; r[2] += cw5; r[3] += cw1h; r[4] += out; r[5] += rsn; r[6] += 1
        if session:
            self.sessions[(hour[:10], provider)].add(hashlib.sha1(session.encode()).hexdigest()[:12])


def collect_claude(agg, root):
    best = {}  # message key -> record; a message is logged once per content block, keep the most complete usage
    anon = 0
    for path in glob.iglob(os.path.join(root, "**", "*.jsonl"), recursive=True):
        try:
            fh = open(path, encoding="utf-8", errors="replace")
        except OSError:
            continue
        with fh:
            for line in fh:
                if '"usage"' not in line or '"assistant"' not in line:
                    continue
                try:
                    d = json.loads(line)
                except Exception:
                    continue
                if d.get("type") != "assistant":
                    continue
                m = d.get("message") or {}
                u = m.get("usage")
                model = m.get("model")
                if not u or model == "<synthetic>":
                    continue
                ts = parse_ts(d.get("timestamp", ""))
                if not ts:
                    continue
                cc = u.get("cache_creation") or {}
                cw_total = u.get("cache_creation_input_tokens") or 0
                cw1h = cc.get("ephemeral_1h_input_tokens") or 0
                rec = (ts, model, d.get("sessionId"), u.get("input_tokens") or 0,
                       u.get("cache_read_input_tokens") or 0, max(cw_total - cw1h, 0), cw1h,
                       u.get("output_tokens") or 0,
                       ((u.get("output_tokens_details") or {}).get("thinking_tokens")) or 0)
                key = (m.get("id"), d.get("requestId"))
                if not key[0]:
                    anon += 1
                    key = ("anon", anon)
                prev = best.get(key)
                if prev is None or sum(rec[3:8]) > sum(prev[3:8]):
                    best[key] = rec
    for ts, model, session, *nums in best.values():
        agg.add(ts, "claude", model, session, *nums)


def collect_codex(agg, root):
    for path in glob.iglob(os.path.join(root, "**", "*.jsonl"), recursive=True):
        model, session, last_total = None, None, None
        try:
            fh = open(path, encoding="utf-8", errors="replace")
        except OSError:
            continue
        with fh:
            for line in fh:
                if '"token_count"' not in line and '"turn_context"' not in line and '"session_meta"' not in line:
                    continue
                try:
                    d = json.loads(line)
                except Exception:
                    continue
                t, p = d.get("type"), d.get("payload") or {}
                if t == "session_meta":
                    session = p.get("id") or p.get("session_id")
                elif t == "turn_context":
                    model = p.get("model") or model
                elif t == "event_msg" and p.get("type") == "token_count":
                    info = p.get("info")
                    if not info:
                        continue
                    tot = (info.get("total_token_usage") or {}).get("total_tokens")
                    if tot is not None and tot == last_total:
                        continue  # duplicate emission
                    last_total = tot
                    lu = info.get("last_token_usage") or {}
                    ts = parse_ts(d.get("timestamp", ""))
                    if not ts:
                        continue
                    inp = lu.get("input_tokens") or 0
                    cached = lu.get("cached_input_tokens") or 0
                    cw = lu.get("cache_write_input_tokens") or 0
                    agg.add(ts, "codex", model, session, max(inp - cached - cw, 0), cached, cw, 0,
                            lu.get("output_tokens") or 0, lu.get("reasoning_output_tokens") or 0)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tz-offset-min", type=int, default=330)
    ap.add_argument("--out", default="-")
    a = ap.parse_args()
    agg = Agg(timezone(timedelta(minutes=a.tz_offset_min)))
    collect_claude(agg, os.path.join(HOME, ".claude", "projects"))
    collect_codex(agg, os.path.join(HOME, ".codex", "sessions"))
    out = {
        "version": 1,
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "tzOffsetMin": a.tz_offset_min,
        "fields": ["hour", "provider", "model", "input", "cacheRead", "cacheWrite5m", "cacheWrite1h", "output", "reasoning", "requests"],
        "rows": [[h, p, m, *v] for (h, p, m), v in sorted(agg.rows.items())],
        "sessions": [[day, p, sorted(s)] for (day, p), s in sorted(agg.sessions.items())],
    }
    data = json.dumps(out, separators=(",", ":"))
    if a.out == "-":
        sys.stdout.write(data)
    else:
        with open(a.out, "w") as f:
            f.write(data)


if __name__ == "__main__":
    main()
