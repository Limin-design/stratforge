/**
 * Security smoke test — the guards around the user's AI key and the page itself.
 *   - the key is never sent over plain http:// to another machine (local servers are fine)
 *   - provider error text (shown AND saved in chat history) never carries the key
 *   - the Content-Security-Policy blocks inline/eval'd scripts, and the desktop shell
 *     uses exactly the same policy as the web build
 * Run: pnpm --filter @stratforge/web smoke:security
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { keyTransportProblem, runAgent, safeErrorText, type AgentEvent } from "../src/agent/llmClient.js";
import { CSP_DIRECTIVES, cspString } from "../csp.js";

const assert = (cond: boolean, msg: string) => {
  if (!cond) {
    console.error("FAIL:", msg);
    throw new Error(msg);
  }
};
// test-only placeholders, not real keys
const KEY = "sk-or-v1-" + "a".repeat(40);
const GROQ = "gsk_" + "b".repeat(40);

// 1. Transport rules.
assert(keyTransportProblem("https://openrouter.ai/api/v1", KEY) === null, "https with a key is fine");
assert(keyTransportProblem("http://localhost:11434/v1", "") === null, "local http without a key is fine");
assert(keyTransportProblem("http://127.0.0.1:1234/v1", KEY) === null, "local http with a key is fine");
assert(keyTransportProblem("http://[::1]:1234/v1", KEY) === null, "ipv6 loopback is local");
assert(keyTransportProblem("http://api.example.com/v1", KEY) !== null, "remote http with a key must be refused");
assert(keyTransportProblem("http://localhost.evil.com/v1", KEY) !== null, "a host that only starts with 'localhost' is remote");
assert(keyTransportProblem("https://user:pw@api.example.com/v1", KEY) !== null, "credentials inside the URL are refused");
assert(keyTransportProblem("ftp://api.example.com", KEY) !== null, "non-http schemes are refused");
assert(keyTransportProblem("not a url", KEY) !== null, "garbage is refused");

// 2. Error text scrubbing.
const echoed = `401 Unauthorized — {"error":"Incorrect API key provided: ${KEY}"}`;
assert(!safeErrorText(echoed, KEY).includes(KEY), "the exact key is removed from error text");
assert(!safeErrorText(`bad key ${GROQ}`, "").includes(GROQ), "Groq-style keys are removed even when not the current key");
const odd = "custom-provider-key-0123456789";
assert(!safeErrorText(`denied for ${odd}`, odd).includes(odd), "an unrecognised key format is removed when it is the current key");

async function agentChecks(): Promise<void> {
  const realFetch = globalThis.fetch;
  try {
    // 3. runAgent must not even open a connection for a refused transport.
    let called = false;
    globalThis.fetch = (async () => {
      called = true;
      return new Response("{}");
    }) as typeof fetch;
    const events: AgentEvent[] = [];
    await runAgent({ baseUrl: "http://api.example.com/v1", apiKey: KEY, model: "m" }, [], [], async () => null, (e) => events.push(e));
    assert(!called, "no request may be made when the transport is refused");
    assert(events.some((e) => e.type === "error"), "the refusal is reported to the user");

    // 4. A provider that echoes the key back: the event the UI shows/saves has no key.
    globalThis.fetch = (async () => new Response(`{"error":"Incorrect API key provided: ${KEY}"}`, { status: 401, statusText: "Unauthorized" })) as typeof fetch;
    const ev2: AgentEvent[] = [];
    await runAgent({ baseUrl: "https://api.example.com/v1", apiKey: KEY, model: "m" }, [], [], async () => null, (e) => ev2.push(e));
    const err = ev2.find((e) => e.type === "error");
    assert(!!err && err.type === "error" && !err.text.includes(KEY), "provider error echoing the key is scrubbed");
  } finally {
    globalThis.fetch = realFetch;
  }
}

// 5. CSP.
const script = CSP_DIRECTIVES["script-src"].join(" ");
assert(!/unsafe-inline|unsafe-eval|\*/.test(script), "script-src must not allow inline, eval or wildcards");
assert(CSP_DIRECTIVES["object-src"].join(" ") === "'none'", "plugins are blocked");
assert(!CSP_DIRECTIVES["connect-src"].includes("http:"), "connect-src must not allow plain http to any host");
const tauriConf = JSON.parse(
  readFileSync(fileURLToPath(new URL("../../desktop/src-tauri/tauri.conf.json", import.meta.url)), "utf8")
) as { app: { security: { csp: string } } };
assert(tauriConf.app.security.csp === cspString(), "the desktop CSP must equal the web build CSP (apps/web/csp.ts)");

agentChecks()
  .then(() => console.log("security-smoke: OK (key transport, error scrubbing, no request on refusal, CSP web = desktop)"))
  .catch((e) => {
    console.error("security-smoke FAILED:", e);
    process.exit(1);
  });
