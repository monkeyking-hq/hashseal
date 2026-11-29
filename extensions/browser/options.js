/**
 * HashSeal MV3 options page — verification settings, allowed_signers, custom HTTPS hosts.
 * Never uses innerHTML with untrusted data; uses textContent + replaceChildren().
 *
 * Copyright (c) 2026 Nathan A. Chadwick
 */
"use strict";

const DEFAULT_SETTINGS = {
  autoVerify: true,
  unicodePolicy: "fail",
  requireSignature: false,
  allowedSigners: "",
  customHosts: [],
};

const autoVerifyEl = document.getElementById("opt-auto-verify");
const unicodeEl = document.getElementById("opt-unicode");
const requireSigEl = document.getElementById("opt-require-sig");
const signersEl = document.getElementById("opt-allowed-signers");
const signersCountEl = document.getElementById("signers-count");
const customHostInputEl = document.getElementById("opt-custom-host");
const customHostsListEl = document.getElementById("custom-hosts-list");
const saveStatusEl = document.getElementById("save-status");

function setStatus(msg, isError = false) {
  saveStatusEl.textContent = msg;
  saveStatusEl.className = isError ? "status-msg error" : "status-msg";
}

function updateSignersCount() {
  const api = globalThis.HashsealVerify;
  const entries = api && typeof api.parseAllowedSigners === "function"
    ? api.parseAllowedSigners(signersEl.value)
    : [];
  signersCountEl.textContent = `${entries.length} trusted Ed25519 signer entry(s) parsed.`;
}

function normalizeOrigin(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) throw new Error("Enter an https:// origin");
  let u;
  try {
    u = new URL(trimmed);
  } catch {
    throw new Error("Invalid URL");
  }
  if (u.protocol !== "https:") {
    throw new Error("Only https:// origins are allowed");
  }
  return u.origin;
}

function renderCustomHosts(hosts) {
  const items = [];
  for (const origin of hosts) {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = origin;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ghost small";
    btn.textContent = "Remove";
    btn.addEventListener("click", async () => {
      await removeCustomHost(origin);
    });

    li.appendChild(span);
    li.appendChild(btn);
    items.push(li);
  }
  customHostsListEl.replaceChildren(...items);
}

async function removeCustomHost(origin) {
  const stored = await chrome.storage.local.get(DEFAULT_SETTINGS);
  const next = (Array.isArray(stored.customHosts) ? stored.customHosts : []).filter(
    (h) => h !== origin
  );
  await chrome.storage.local.set({ customHosts: next });
  try {
    await chrome.permissions.remove({ origins: [`${origin}/*`] });
  } catch {
    // Ignore if browser rejects removing optional origin
  }
  await chrome.runtime.sendMessage({ type: "HASHSEAL_SYNC_CUSTOM_HOSTS" });
  renderCustomHosts(next);
  setStatus(`Removed ${origin}`);
}

document.getElementById("btn-add-host").addEventListener("click", async () => {
  try {
    const origin = normalizeOrigin(customHostInputEl.value);
    const granted = await chrome.permissions.request({
      origins: [`${origin}/*`],
    });
    if (!granted) {
      setStatus("Permission request was declined.", true);
      return;
    }
    const stored = await chrome.storage.local.get(DEFAULT_SETTINGS);
    const current = Array.isArray(stored.customHosts) ? stored.customHosts : [];
    const next = current.includes(origin) ? current : [...current, origin];
    await chrome.storage.local.set({ customHosts: next });
    await chrome.runtime.sendMessage({ type: "HASHSEAL_SYNC_CUSTOM_HOSTS" });
    customHostInputEl.value = "";
    renderCustomHosts(next);
    setStatus(`Added ${origin}`);
  } catch (err) {
    setStatus(err && err.message ? err.message : String(err), true);
  }
});

document.getElementById("btn-save").addEventListener("click", async () => {
  await chrome.storage.local.set({
    autoVerify: Boolean(autoVerifyEl.checked),
    unicodePolicy: unicodeEl.value,
    requireSignature: Boolean(requireSigEl.checked),
    allowedSigners: signersEl.value,
  });
  setStatus("Saved.");
});

signersEl.addEventListener("input", updateSignersCount);

(async () => {
  const stored = await chrome.storage.local.get(DEFAULT_SETTINGS);
  autoVerifyEl.checked = stored.autoVerify !== false;
  unicodeEl.value = ["fail", "warn", "off"].includes(stored.unicodePolicy)
    ? stored.unicodePolicy
    : "fail";
  requireSigEl.checked = Boolean(stored.requireSignature);
  signersEl.value =
    typeof stored.allowedSigners === "string" ? stored.allowedSigners : "";
  updateSignersCount();
  renderCustomHosts(Array.isArray(stored.customHosts) ? stored.customHosts : []);
})().catch((err) => {
  setStatus(err && err.message ? err.message : String(err), true);
});
