#!/usr/bin/env python3
"""Merge collector outputs from several machines, price them, write the site dataset.

usage: merge.py --rates RATES.json --out src/data/usage.json raw/*.json
Rates file: LiteLLM model_prices_and_context_window.json (or T3's cached copy,
which wraps it in {"document": ...}).
"""
import argparse, json
from collections import defaultdict
from datetime import datetime, timedelta, timezone


def load_rates(path):
    d = json.load(open(path))
    return d.get("document", d)


def find_rate(rates, model):
    if model in rates and rates[model].get("input_cost_per_token") is not None:
        return rates[model]
    for prefix in ("anthropic/", "openai/", "azure/", "azure_ai/"):
        r = rates.get(prefix + model)
        if r and r.get("input_cost_per_token") is not None:
            return r
    for k, r in rates.items():
        if k.endswith("/" + model) and r.get("input_cost_per_token") is not None:
            return r
    return None


def merge(rates, inputs):
    """inputs: collector outputs (dicts). Returns the site dataset."""
    rows = defaultdict(lambda: [0] * 7)
    sessions = defaultdict(set)
    tz = 330
    generated = None
    for d in inputs:
        tz = d.get("tzOffsetMin", tz)
        g = datetime.fromisoformat(d["generatedAt"])
        generated = max(generated, g) if generated else g
        for h, p, m, *v in d["rows"]:
            r = rows[(h, p, m)]
            for i, x in enumerate(v):
                r[i] += x
        for key, p, ids in d["sessions"]:  # "YYYY-MM-DDTHH" (current) or "YYYY-MM-DD" (older snapshots)
            sessions[(key, p)].update(ids)

    out_rows, unpriced = [], set()
    for (h, p, m), (inp, cr, cw5, cw1h, out, rsn, req) in sorted(rows.items()):
        rate = find_rate(rates, m)
        if rate:
            ci = inp * rate["input_cost_per_token"]
            ccr = cr * (rate.get("cache_read_input_token_cost") or rate["input_cost_per_token"])
            cw_rate = rate.get("cache_creation_input_token_cost") or rate["input_cost_per_token"]
            ccw = cw5 * cw_rate + cw1h * (rate.get("cache_creation_input_token_cost_above_1hr") or cw_rate * 1.6)
            co = out * (rate.get("output_cost_per_token") or 0)
            saved = cr * rate["input_cost_per_token"] - ccr
            costs = [round(ci, 5), round(ccr, 5), round(ccw, 5), round(co, 5), round(saved, 5)]
        else:
            unpriced.add(m)
            costs = [None, None, None, None, None]
        out_rows.append([h, p, m, inp, cr, cw5 + cw1h, out, rsn, req, *costs])

    # distinct session counts per day and for the site's ranges
    local_now = generated.astimezone(timezone(timedelta(minutes=tz)))
    daily = defaultdict(set)
    for (key, p), ids in sessions.items():
        daily[(key[:10], p)].update(ids)
    per_day = [[day, p, len(ids)] for (day, p), ids in sorted(daily.items())]

    def window(start):
        acc = defaultdict(set)
        for (key, p), ids in sessions.items():
            if key[: len(start)] >= start:  # hour keys compare by hour, day keys by day
                acc[p].update(ids)
                acc["*"].update(ids)
        return {k: len(v) for k, v in acc.items()}

    # 24h = rolling, from generatedAt - 24h floored to 10 minutes; must match rangeStartHour() in src/lib/usage.ts
    t = local_now - timedelta(hours=24)
    windows = {"24h": window(t.strftime("%Y-%m-%dT%H:") + f"{t.minute // 10 * 10:02d}")}
    for label, days in (("7d", 7), ("30d", 30), ("90d", 90)):
        windows[label] = window((local_now - timedelta(days=days - 1)).strftime("%Y-%m-%d"))
    windows["all"] = window("")

    data = {
        "version": 1,
        "generatedAt": generated.isoformat(),
        "tzOffsetMin": tz,
        "fields": ["hour", "provider", "model", "input", "cacheRead", "cacheWrite", "output", "reasoning", "requests",
                   "costInput", "costCacheRead", "costCacheWrite", "costOutput", "cacheSavings"],
        "rows": out_rows,
        "sessionsPerDay": per_day,
        "sessionWindows": windows,
        "unpriced": sorted(unpriced),
    }
    return data


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rates", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("inputs", nargs="+")
    a = ap.parse_args()
    data = merge(load_rates(a.rates), [json.load(open(p)) for p in a.inputs])
    with open(a.out, "w") as f:
        json.dump(data, f, separators=(",", ":"))
    print(f"{len(data['rows'])} rows, unpriced: {data['unpriced'] or 'none'}")


if __name__ == "__main__":
    main()
