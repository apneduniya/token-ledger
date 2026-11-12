#!/usr/bin/env python3
"""Live usage endpoint for the Reload button.

GET /usage  (Authorization: Bearer $LEDGER_API_TOKEN)
  Re-collects on this machine and the Mac (incrementally), merges, prices and
  returns the site dataset. At most one refresh per MIN_AGE seconds, whoever
  asks; concurrent callers share the same refresh. Takes no input, so callers
  can trigger a recount but never change the numbers.

GET /health  -> "ok" (no auth)

Env: LEDGER_API_TOKEN (required), PORT (8330), MIN_AGE (60), MAC_HOST (mac),
     RATES (LiteLLM price file).
"""
import hmac, json, os, subprocess, sys, threading, time
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from merge import load_rates, merge  # noqa: E402

TOKEN = os.environ.get("LEDGER_API_TOKEN", "")
PORT = int(os.environ.get("PORT", "8330"))
MIN_AGE = float(os.environ.get("MIN_AGE", "60"))
MAC = os.environ.get("MAC_HOST", "mac")
RATES = os.environ.get("RATES") or os.path.expanduser("~/.t3/userdata/usage-model-rates.json")
STATE = os.path.expanduser("~/.cache/token-ledger")
RAW = os.path.join(ROOT, "raw")
SSH = ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=8", "-o", "ControlMaster=auto",
       "-o", f"ControlPath={STATE}/ssh-%C", "-o", "ControlPersist=900"]

MAC_BACKOFF = float(os.environ.get("MAC_BACKOFF", "600"))
mac_failed = [0.0]
lock = threading.Lock()
cache = {"at": 0.0, "body": b""}


def run(cmd, stdin=None, timeout=60):
    with open(stdin, "rb") if stdin else open(os.devnull, "rb") as fin:
        p = subprocess.run(cmd, stdin=fin, capture_output=True, timeout=timeout)
    if p.returncode != 0:
        raise RuntimeError(p.stderr.decode(errors="replace")[-300:])
    return json.loads(p.stdout)


def collect_vps():
    return run([sys.executable, os.path.join(HERE, "collect.py"), "--cache", os.path.join(RAW, "collect-state.json")], timeout=120)


def collect_mac():
    # mac.sh writes raw/mac.json and keeps a backup of the Mac's collector state in raw/
    env = {**os.environ, "SSH_OPTS": " ".join(SSH[1:])}
    p = subprocess.run([os.path.join(HERE, "mac.sh"), MAC, RAW], capture_output=True, timeout=40, env=env)
    if p.returncode != 0:
        raise RuntimeError(p.stderr.decode(errors="replace")[-200:] or f"exit {p.returncode}")
    with open(os.path.join(RAW, "mac.json")) as f:
        return json.load(f)


def save(name, d):
    tmp = os.path.join(RAW, name + ".tmp")
    with open(tmp, "w") as f:
        json.dump(d, f, separators=(",", ":"))
    os.replace(tmp, os.path.join(RAW, name))


def refresh():
    t0 = time.time()
    with ThreadPoolExecutor(2) as ex:
        fv = ex.submit(collect_vps)
        # an asleep Mac costs the full timeout, so after a failure skip it for MAC_BACKOFF seconds
        fm = ex.submit(collect_mac) if time.time() - mac_failed[0] > MAC_BACKOFF else None
        vps = fv.result()
        try:
            if fm is None:
                raise RuntimeError("skipped, failed recently")
            mac = fm.result()
        except Exception as e:  # asleep or offline: keep the last snapshot
            if fm is not None:
                mac_failed[0] = time.time()
            print(f"mac: {str(e)[:120]}", file=sys.stderr)
            try:
                mac = json.load(open(os.path.join(RAW, "mac.json")))
            except (OSError, ValueError):
                mac = None
    save("vps.json", vps)
    data = merge(load_rates(rates_path()), [d for d in (vps, mac) if d])
    print(f"refreshed in {time.time() - t0:.1f}s, {len(data['rows'])} rows", file=sys.stderr)
    return json.dumps(data, separators=(",", ":")).encode()


LITELLM = "https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json"


def rates_path():
    """T3's cached LiteLLM price file when present, else our own copy in raw/, refreshed daily."""
    if os.path.getsize(RATES) if os.path.exists(RATES) else 0:
        return RATES
    own = os.path.join(RAW, "rates.json")
    if not os.path.exists(own) or time.time() - os.path.getmtime(own) > 86400:
        try:
            import urllib.request
            with urllib.request.urlopen(LITELLM, timeout=20) as r:
                body = r.read()
            json.loads(body)
            with open(own + ".tmp", "wb") as f:
                f.write(body)
            os.replace(own + ".tmp", own)
        except Exception as e:  # keep the old copy if the download fails
            print(f"rates download failed: {e}", file=sys.stderr)
    return own


def current():
    with lock:  # single flight: callers during a refresh wait and get its result
        if time.time() - cache["at"] >= MIN_AGE:
            cache["body"], cache["at"] = refresh(), time.time()
        return cache["body"], cache["at"]


class Handler(BaseHTTPRequestHandler):
    server_version = "ledger"
    sys_version = ""

    def send(self, code, body, ctype="application/json", extra=None):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass  # caller gave up (e.g. a timeout); the refreshed data is still cached for the next one

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path == "/health":
            return self.send(200, b"ok", "text/plain")
        if path != "/usage":
            return self.send(404, b'{"error":"not found"}')
        got = self.headers.get("Authorization", "")
        if not TOKEN or not hmac.compare_digest(got.encode(), f"Bearer {TOKEN}".encode()):
            return self.send(401, b'{"error":"unauthorized"}')
        try:
            body, at = current()
        except Exception as e:
            print(f"refresh failed: {e}", file=sys.stderr)
            return self.send(502, b'{"error":"refresh failed"}')
        self.send(200, body, extra={"X-Refreshed-At": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(at))})

    def log_message(self, fmt, *args):
        pass


if __name__ == "__main__":
    if not TOKEN:
        sys.exit("LEDGER_API_TOKEN is not set")
    os.makedirs(STATE, exist_ok=True)
    os.makedirs(RAW, exist_ok=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
