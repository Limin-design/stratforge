/**
 * Vault crypto smoke test — proves the zero-knowledge guarantee holds.
 *
 * The vault is the product's crown jewel (keys "never seen by anyone"). Its crypto
 * path must be the MOST-tested code, not the least. This exercises the pure
 * encrypt/decrypt functions (no localStorage/DOM needed) under Node's Web Crypto:
 *   - round-trip: encryptJson → decryptJson returns the exact value
 *   - wrong passphrase is rejected (AES-GCM auth tag fails)
 *   - tampered ciphertext is rejected
 *   - blobs are non-deterministic (fresh salt+iv per encrypt) and never contain the plaintext
 *
 * Run: node --experimental-strip-types scripts/vault-smoke.ts
 */
import { encryptJson, decryptJson, needsUpgrade, passphraseProblem, MIN_PASSPHRASE_LENGTH } from "../src/agent/vault.ts";

/** The pre-v2 format, rebuilt here so the test proves old saved keys keep working. */
async function legacyEncrypt(value: unknown, passphrase: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 250_000, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"]
  );
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(value))));
  return Buffer.concat([salt, iv, ct]).toString("base64");
}
const fake = (prefix: string, length: number): string => prefix + "x".repeat(length - prefix.length); // test-only placeholder, not a real key

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(msg);
}

async function expectThrows(fn: () => Promise<unknown>, msg: string): Promise<void> {
  let threw = false;
  try {
    await fn();
  } catch {
    threw = true;
  }
  assert(threw, msg);
}

async function main(): Promise<void> {
  const secret = { apiKey: fake("sk-live-", 24), provider: "openai", nested: { n: 42 } };
  const pass = "correct horse battery staple";

  // 1. round-trip
  const blob = await encryptJson(secret, pass);
  const back = await decryptJson<typeof secret>(blob, pass);
  assert(JSON.stringify(back) === JSON.stringify(secret), "round-trip must return the exact value");

  // 2. wrong passphrase rejected
  await expectThrows(() => decryptJson(blob, "wrong passphrase"), "wrong passphrase must be rejected");

  // 3. tampered ciphertext rejected (flip a byte near the end of the base64 blob)
  const tampered = blob.slice(0, -4) + (blob.slice(-4) === "AAAA" ? "BBBB" : "AAAA");
  await expectThrows(() => decryptJson(tampered, pass), "tampered ciphertext must be rejected");

  // 4. non-deterministic: two encrypts of the same value differ (fresh salt+iv)
  const blob2 = await encryptJson(secret, pass);
  assert(blob !== blob2, "two encryptions of the same value must differ (random salt+iv)");
  // ...and both still decrypt
  assert(
    JSON.stringify(await decryptJson(blob2, pass)) === JSON.stringify(secret),
    "second blob must also round-trip"
  );

  // 5. the plaintext key must never appear in the stored blob
  assert(!blob.includes(secret.apiKey), "ciphertext blob must not contain the plaintext key");
  // and decoded bytes must not contain it either
  const decoded = Buffer.from(blob, "base64").toString("latin1");
  assert(!decoded.includes(secret.apiKey), "decoded blob bytes must not contain the plaintext key");

  // 6. new blobs use the v2 format (600k PBKDF2 iterations) and are not flagged for upgrade
  assert(blob.startsWith("v2.") && !needsUpgrade(blob), "new blobs must be v2");

  // 7. a legacy v1 blob (no prefix, 250k iterations) still decrypts and is flagged for upgrade
  const legacy = await legacyEncrypt(secret, pass);
  assert(needsUpgrade(legacy), "legacy blobs must be flagged for upgrade");
  assert(JSON.stringify(await decryptJson(legacy, pass)) === JSON.stringify(secret), "legacy blob must still decrypt");
  await expectThrows(() => decryptJson(legacy, "wrong passphrase"), "legacy blob: wrong passphrase rejected");

  // 8. weak passphrases are refused when saving
  assert(passphraseProblem("short") !== null, "short passphrase refused");
  assert(passphraseProblem("aaaaaaaaaaaa") !== null, "repetitive passphrase refused");
  assert(passphraseProblem(pass) === null, "a long passphrase is accepted");
  assert(MIN_PASSPHRASE_LENGTH >= 10, "minimum passphrase length must stay at 10+");

  console.log("vault-smoke: OK (round-trip, wrong-pass reject, tamper reject, non-deterministic, no-plaintext-leak, v2 format, legacy upgrade, weak passphrase refused)");
}

main().catch((e) => {
  console.error("vault-smoke FAILED:", e);
  process.exit(1);
});
