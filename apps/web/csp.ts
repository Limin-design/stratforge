/**
 * Content-Security-Policy for the built app (web build and the Tauri desktop shell).
 *
 * Why: the AI key is decrypted into this page's memory, so any injected script could
 * read it. The policy only allows scripts that ship with the app ('self'), no inline
 * or eval'd code, no plugins and no framing tricks. `connect-src` has to stay open to
 * any https:// host because the analyst talks to whatever provider the user picks.
 *
 * Kept out of `pnpm dev` on purpose: Vite's dev server injects inline scripts (React
 * refresh) that this policy would block.
 */
export const CSP_DIRECTIVES: Record<string, string[]> = {
  "default-src": ["'self'"],
  // gc.zgo.at = the GoatCounter visit counter the public site adds to its copy of the build.
  "script-src": ["'self'", "https://gc.zgo.at"],
  // lightweight-charts and dockview set inline styles.
  "style-src": ["'self'", "'unsafe-inline'"],
  "img-src": ["'self'", "data:", "blob:", "https://nullcompute.goatcounter.com"],
  "font-src": ["'self'", "data:"],
  // Providers chosen by the user (https), Binance/Bybit live streams (wss), local servers
  // (Ollama, LM Studio, the Kronos server). Tauri 2 IPC needs ipc: / ipc.localhost.
  "connect-src": [
    "'self'",
    "https:",
    "wss:",
    "http://localhost:*",
    "http://127.0.0.1:*",
    "ipc:",
    "http://ipc.localhost",
  ],
  "worker-src": ["'self'", "blob:"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'none'"],
};

export function cspString(directives = CSP_DIRECTIVES): string {
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ");
}
