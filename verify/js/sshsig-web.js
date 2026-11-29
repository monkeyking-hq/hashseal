/**
 * Pure-JS OpenSSH SSHSIG parser + Ed25519 verifier using Web Crypto (`crypto.subtle`).
 * Mirrors verify/js/sshsig.js for `ssh-ed25519` in namespace `hashseal`. Zero dependencies.
 *
 * Copyright (c) 2026 Nathan A. Chadwick
 */
"use strict";

// DER SubjectPublicKeyInfo prefix for Ed25519 (RFC 8410):
// SEQUENCE { SEQUENCE { OID 1.3.101.112 }, BIT STRING (32 bytes) }
const ED25519_SPKI_PREFIX = new Uint8Array([
  0x30, 0x2a, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x03, 0x21, 0x00,
]);

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: false });

function base64ToBytes(b64) {
  const clean = String(b64).replace(/\s+/g, "");
  if (typeof atob === "function") {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }
  if (typeof Buffer !== "undefined" && typeof Buffer.from === "function") {
    const buf = Buffer.from(clean, "base64");
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  throw new Error("no base64 decoder available");
}

function bytesEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function concatBytes(chunks) {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

class Reader {
  constructor(buf) {
    this.buf = buf;
    this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    this.off = 0;
  }
  remaining() {
    return this.buf.length - this.off;
  }
  readBytes(n) {
    if (n < 0 || this.off + n > this.buf.length) {
      throw new Error("unexpected EOF in SSHSIG");
    }
    const s = this.buf.subarray(this.off, this.off + n);
    this.off += n;
    return s;
  }
  readU32() {
    if (this.off + 4 > this.buf.length) {
      throw new Error("unexpected EOF reading u32");
    }
    const v = this.view.getUint32(this.off, false);
    this.off += 4;
    return v;
  }
  readString() {
    const len = this.readU32();
    return this.readBytes(len);
  }
}

function sshString(bufOrStr) {
  const b =
    bufOrStr instanceof Uint8Array
      ? bufOrStr
      : textEncoder.encode(String(bufOrStr));
  const out = new Uint8Array(4 + b.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, b.length, false);
  out.set(b, 4);
  return out;
}

function parseSshSigArmor(armor) {
  const lines = String(armor)
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim());
  const start = lines.indexOf("-----BEGIN SSH SIGNATURE-----");
  const end = lines.indexOf("-----END SSH SIGNATURE-----");
  if (start < 0 || end <= start) {
    throw new Error("invalid SSH SIGNATURE armor");
  }
  const b64 = lines.slice(start + 1, end).join("");
  if (!b64) throw new Error("empty SSH SIGNATURE armor");
  return base64ToBytes(b64);
}

function parseSshSig(armor) {
  const raw = parseSshSigArmor(armor);
  const r = new Reader(raw);
  const magic = r.readBytes(6);
  if (textDecoder.decode(magic) !== "SSHSIG") {
    throw new Error("bad SSHSIG magic");
  }
  const version = r.readU32();
  if (version !== 1) {
    throw new Error(`unsupported SSHSIG version ${version}`);
  }
  const pubBlob = r.readString();
  const namespace = textDecoder.decode(r.readString());
  const reserved = r.readString();
  const hashAlg = textDecoder.decode(r.readString());
  const sigBlob = r.readString();
  if (r.remaining() !== 0) {
    throw new Error("trailing bytes in SSHSIG");
  }

  const pr = new Reader(pubBlob);
  const pubType = textDecoder.decode(pr.readString());
  if (pubType !== "ssh-ed25519") {
    throw new Error(`unsupported SSH key type: ${pubType}`);
  }
  const pubKey = pr.readString();
  if (pubKey.length !== 32) {
    throw new Error("invalid Ed25519 public key length");
  }

  const sr = new Reader(sigBlob);
  const sigType = textDecoder.decode(sr.readString());
  if (sigType !== "ssh-ed25519") {
    throw new Error(`unsupported SSH sig type: ${sigType}`);
  }
  const sigBytes = sr.readString();
  if (sigBytes.length !== 64) {
    throw new Error("invalid Ed25519 signature length");
  }

  return { pubBlob, pubKey, namespace, reserved, hashAlg, sigBytes };
}

/**
 * Parse OpenSSH allowed_signers text into [{ principal, keyBlob }].
 */
function parseAllowedSigners(text) {
  const entries = [];
  for (const rawLine of String(text || "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 3) continue;
    const principals = parts[0]
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    let idx = 1;
    if (
      !parts[idx].startsWith("ssh-") &&
      !parts[idx].startsWith("ecdsa-") &&
      !parts[idx].startsWith("sk-")
    ) {
      idx += 1;
    }
    if (idx + 1 >= parts.length) continue;
    const keyType = parts[idx];
    const b64 = parts[idx + 1];
    if (keyType !== "ssh-ed25519") continue;
    try {
      const keyBlob = base64ToBytes(b64);
      for (const p of principals) {
        entries.push({ principal: p, keyBlob });
      }
    } catch {
      // ignore malformed line
    }
  }
  return entries;
}

/**
 * Verify an OpenSSH SSHSIG over `payload` against `allowedSignersText` via Web Crypto.
 * @param {Uint8Array|string} payload
 * @param {string} armor
 * @param {string} allowedSignersText
 * @param {string} [namespace="hashseal"]
 * @returns {Promise<{ status: "good"|"bad"|"untrusted_key", signer?: string, message?: string }>}
 */
async function verifySshSigAsync(
  payload,
  armor,
  allowedSignersText,
  namespace = "hashseal"
) {
  let parsed;
  try {
    parsed = parseSshSig(armor);
  } catch (e) {
    return { status: "bad", message: e.message };
  }

  if (parsed.namespace !== namespace) {
    return {
      status: "bad",
      message: `namespace mismatch: got ${parsed.namespace}, want ${namespace}`,
    };
  }

  const signers = parseAllowedSigners(allowedSignersText);
  const matching = signers.filter((s) => bytesEqual(s.keyBlob, parsed.pubBlob));
  if (matching.length === 0) {
    return {
      status: "untrusted_key",
      message: "signer key not in allowed_signers",
    };
  }

  const subtle = globalThis.crypto && globalThis.crypto.subtle;
  if (!subtle) {
    return {
      status: "bad",
      message: "Web Crypto subtle API unavailable in this runtime",
    };
  }

  let webHash;
  if (parsed.hashAlg === "sha512") {
    webHash = "SHA-512";
  } else if (parsed.hashAlg === "sha256") {
    webHash = "SHA-256";
  } else {
    return {
      status: "bad",
      message: `unsupported SSHSIG hash: ${parsed.hashAlg}`,
    };
  }

  const dataBuf =
    payload instanceof Uint8Array ? payload : textEncoder.encode(String(payload));
  const hashDigest = new Uint8Array(await subtle.digest(webHash, dataBuf));

  const signedData = concatBytes([
    textEncoder.encode("SSHSIG"),
    sshString(parsed.namespace),
    sshString(parsed.reserved),
    sshString(parsed.hashAlg),
    sshString(hashDigest),
  ]);

  const spkiDer = concatBytes([ED25519_SPKI_PREFIX, parsed.pubKey]);
  try {
    const key = await subtle.importKey(
      "spki",
      spkiDer,
      { name: "Ed25519" },
      false,
      ["verify"]
    );
    const ok = await subtle.verify(
      "Ed25519",
      key,
      parsed.sigBytes,
      signedData
    );
    if (!ok) {
      return { status: "bad", message: "Ed25519 SSHSIG verification failed" };
    }
    return { status: "good", signer: matching[0].principal };
  } catch (e) {
    return {
      status: "bad",
      message: `Ed25519 Web Crypto verify failed: ${e && e.message ? e.message : String(e)}`,
    };
  }
}

module.exports = {
  verifySshSigAsync,
  parseAllowedSigners,
  parseSshSig,
};
