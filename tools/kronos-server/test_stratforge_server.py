"""Request checks for stratforge_server.py (no model, torch or pandas needed: they are stubbed).

Run: python tools/kronos-server/test_stratforge_server.py
"""
import os
import sys, types, threading, json, http.client, importlib.util
for name in ["pandas", "numpy", "torch", "model", "kronos_paths"]:
    m = types.ModuleType(name); sys.modules[name] = m
sys.modules["model"].Kronos = sys.modules["model"].KronosPredictor = sys.modules["model"].KronosTokenizer = object
sys.modules["kronos_paths"].sample_paths = None
spec = importlib.util.spec_from_file_location("srv", os.path.join(os.path.dirname(os.path.abspath(__file__)), "stratforge_server.py")); srv = importlib.util.module_from_spec(spec); spec.loader.exec_module(srv)
class FakeFc:
    model_id = "fake"; max_context = 512
    def forecast(self, candles, p, s): return {"ok": True}
from http.server import ThreadingHTTPServer
httpd = ThreadingHTTPServer(("127.0.0.1", 0), srv.make_handler(FakeFc(), "nowhere"))
port = httpd.server_address[1]
threading.Thread(target=httpd.serve_forever, daemon=True).start()
def req(method, path, headers=None, body=None):
    c = http.client.HTTPConnection("127.0.0.1", port); c.request(method, path, body=body, headers=headers or {})
    r = c.getresponse(); r.read(); return r.status
J = {"Content-Type": "application/json"}
checks = [
  ("health ok", req("GET", "/health"), 200),
  ("rebinding host refused", req("GET", "/health", {"Host": "evil.example:8765"}), 421),
  ("forecast from app ok", req("POST", "/forecast", {**J, "Origin": "http://127.0.0.1:8765"}, "{}"), 200),
  ("forecast no origin (curl) ok", req("POST", "/forecast", J, "{}"), 200),
  ("forecast from nullcompute.cloud ok", req("POST", "/forecast", {**J, "Origin": "https://nullcompute.cloud"}, "{}"), 200),
  ("forecast from other site refused", req("POST", "/forecast", {**J, "Origin": "https://evil.example"}, "{}"), 403),
  ("text/plain simple POST refused", req("POST", "/forecast", {"Content-Type": "text/plain"}, "{}"), 415),
]
bad = [c for c in checks if c[1] != c[2]]
for n, got, want in checks: print(("ok  " if got == want else "FAIL"), n, got)
sys.exit(1 if bad else 0)
