/**
 * HashSeal MV3 background service worker / event script.
 * Ephemeral-safe: all state lives in chrome.storage.local / chrome.storage.session.
 *
 * Copyright (c) 2026 Nathan A. Chadwick
 */
"use strict";

if (typeof importScripts === "function" && !globalThis.HashsealVerify) {
  importScripts("lib/hashseal-verify.browser.js");
}

const CONTEXT_MENU_ID = "hashseal-check-selection";
const CUSTOM_SCRIPT_ID = "hashseal-custom-hosts";
const MAX_RAW_BYTES = 2 * 1024 * 1024;
const RAW_GITHUB_RE =
  /^https:\/\/raw\.githubusercontent\.com\/[^/?#]+\/[^/?#]+\/[^/?#]+\/.+\.(?:md|markdown)$/i;

const DEFAULT_SETTINGS = {
  autoVerify: true,
  unicodePolicy: "fail",
  requireSignature: false,
  allowedSigners: "",
  customHosts: [],
};

const VALID_STATUSES = new Set([
  "valid",
  "mismatch",
  "missing_seal",
  "invalid_format",
  "suspicious_unicode",
  "missing_signature",
  "bad_signature",
  "untrusted_key",
  "unverified_signature",
]);

function tabKey(tabId) {
  return `tab:${tabId}`;
}

async function getSettings() {
  const stored = await chrome.storage.local.get(DEFAULT_SETTINGS);
  return {
    autoVerify: stored.autoVerify !== false,
    unicodePolicy: ["fail", "warn", "off"].includes(stored.unicodePolicy)
      ? stored.unicodePolicy
      : "fail",
    requireSignature: Boolean(stored.requireSignature),
    allowedSigners:
      typeof stored.allowedSigners === "string" ? stored.allowedSigners : "",
    customHosts: Array.isArray(stored.customHosts) ? stored.customHosts : [],
  };
}

function badgeForResult(result) {
  if (!result || typeof result.status !== "string") {
    return { text: "", color: "#5b9fd4" };
  }
  switch (result.status) {
    case "valid":
      return { text: "OK", color: "#2ea043" };
    case "mismatch":
    case "invalid_format":
      return { text: "BAD", color: "#d73a49" };
    case "suspicious_unicode":
      return { text: "UNI", color: "#e36209" };
    case "missing_signature":
    case "bad_signature":
    case "untrusted_key":
    case "unverified_signature":
      return { text: "SIG", color: "#d29922" };
    case "missing_seal":
    default:
      return { text: "", color: "#5b9fd4" };
  }
}

async function setTabBadge(tabId, result) {
  if (typeof tabId !== "number" || tabId < 0) return;
  const { text, color } = badgeForResult(result);
  try {
    await chrome.action.setBadgeText({ tabId, text });
    if (text) {
      await chrome.action.setBadgeBackgroundColor({ tabId, color });
    }
  } catch {
    // Tab may have closed before badge update completed
  }
}

function sanitizeResult(raw) {
  if (!raw || typeof raw !== "object") return null;
  const status = VALID_STATUSES.has(raw.status) ? raw.status : "invalid_format";
  return {
    ok: Boolean(raw.ok),
    status,
    algorithm: typeof raw.algorithm === "string" ? raw.algorithm : null,
    expected: typeof raw.expected === "string" ? raw.expected : null,
    actual: typeof raw.actual === "string" ? raw.actual : null,
    signer: typeof raw.signer === "string" ? raw.signer : null,
    message: typeof raw.message === "string" ? raw.message : null,
    hasSignature: Boolean(raw.hasSignature),
  };
}

async function registerCustomHostScripts() {
  if (!chrome.scripting || typeof chrome.scripting.registerContentScripts !== "function") {
    return;
  }
  const { customHosts } = await getSettings();
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [CUSTOM_SCRIPT_ID] });
  } catch {
    // Ignore if not previously registered
  }
  const matches = customHosts
    .filter((origin) => typeof origin === "string" && /^https:\/\/[^/?#*]+(?::\d+)?$/.test(origin))
    .map((origin) => `${origin}/*`);
  if (matches.length === 0) return;
  try {
    await chrome.scripting.registerContentScripts([
      {
        id: CUSTOM_SCRIPT_ID,
        matches,
        js: ["lib/hashseal-verify.browser.js", "content.js"],
        runAt: "document_idle",
      },
    ]);
  } catch (err) {
    console.warn("HashSeal: failed to register custom host scripts:", err);
  }
}

async function ensureContextMenu() {
  try {
    await chrome.contextMenus.removeAll();
  } catch {
    // Ignore
  }
  chrome.contextMenus.create({
    id: CONTEXT_MENU_ID,
    title: "Check selection with HashSeal",
    contexts: ["selection"],
  });
}

function renderFallbackToastInTab(payload) {
  const HOST_ID = "hashseal-ext-toast-host";
  const existing = document.getElementById(HOST_ID);
  if (existing) existing.remove();

  const host = document.createElement("div");
  host.id = HOST_ID;
  host.style.cssText =
    "position:fixed;bottom:16px;right:16px;z-index:2147483647;pointer-events:auto;";
  const shadow = host.attachShadow({ mode: "closed" });

  const style = document.createElement("style");
  style.textContent = `
    .toast {
      font-family: system-ui, -apple-system, Segoe UI, sans-serif;
      font-size: 13px;
      line-height: 1.4;
      color: #e7ecf3;
      background: #0b0e14;
      border: 1px solid #2a3548;
      border-left: 4px solid #5b9fd4;
      border-radius: 8px;
      padding: 10px 14px;
      max-width: 360px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
      display: flex;
      align-items: flex-start;
      gap: 10px;
    }
    .toast.ok { border-left-color: #3dd68c; }
    .toast.bad { border-left-color: #f07178; }
    .toast.warn { border-left-color: #e6b450; }
    .body { flex: 1; min-width: 0; }
    .title { font-weight: 650; margin-bottom: 2px; }
    .detail { color: #8b9bb4; font-size: 12px; word-break: break-word; }
    button {
      background: transparent;
      border: none;
      color: #8b9bb4;
      cursor: pointer;
      font-size: 15px;
      line-height: 1;
      padding: 0 2px;
    }
    button:hover { color: #e7ecf3; }
  `;

  const box = document.createElement("div");
  const tone = payload.ok
    ? "ok"
    : payload.status === "missing_seal"
      ? "warn"
      : "bad";
  box.className = `toast ${tone}`;

  const body = document.createElement("div");
  body.className = "body";

  const title = document.createElement("div");
  title.className = "title";
  title.textContent = payload.title || "HashSeal";

  const detail = document.createElement("div");
  detail.className = "detail";
  detail.textContent = payload.detail || "";

  body.appendChild(title);
  if (payload.detail) body.appendChild(detail);

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.setAttribute("aria-label", "Dismiss");
  closeBtn.textContent = "×";
  closeBtn.addEventListener("click", () => host.remove());

  box.appendChild(body);
  box.appendChild(closeBtn);
  shadow.appendChild(style);
  shadow.appendChild(box);
  document.documentElement.appendChild(host);
  setTimeout(() => {
    if (host.isConnected) host.remove();
  }, 6000);
}

chrome.runtime.onInstalled.addListener(async () => {
  await ensureContextMenu();
  await registerCustomHostScripts();
});

chrome.runtime.onStartup.addListener(async () => {
  await ensureContextMenu();
  await registerCustomHostScripts();
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID) return;
  const text = typeof info.selectionText === "string" ? info.selectionText : "";
  if (!text.trim()) return;

  const settings = await getSettings();
  const result = await globalThis.HashsealVerify.checkDocumentTextAsync(text, {
    unicodePolicy: settings.unicodePolicy,
    allowedSigners: settings.allowedSigners,
    requireSignature: settings.requireSignature,
  });

  const entry = {
    path: "selection",
    url: tab && typeof tab.url === "string" ? tab.url : "",
    checkedAt: Date.now(),
    result: sanitizeResult(result),
  };
  await chrome.storage.session.set({ lastSelection: entry });

  const tabId = tab && typeof tab.id === "number" ? tab.id : undefined;
  if (tabId !== undefined) {
    await setTabBadge(tabId, entry.result);
    const toastPayload = {
      ok: entry.result.ok,
      status: entry.result.status,
      title: entry.result.ok
        ? entry.result.signer
          ? `HashSeal: VALID (${entry.result.signer})`
          : "HashSeal: VALID"
        : `HashSeal: ${entry.result.status.toUpperCase()}`,
      detail:
        entry.result.message ||
        (entry.result.expected ? `expected ${entry.result.expected}` : ""),
    };

    try {
      await chrome.tabs.sendMessage(tabId, {
        type: "HASHSEAL_SHOW_TOAST",
        payload: toastPayload,
      });
    } catch {
      try {
        await chrome.scripting.executeScript({
          target: { tabId },
          func: renderFallbackToastInTab,
          args: [toastPayload],
        });
      } catch {
        // Restricted pages (chrome://, about:, PDF viewer) cannot be scripted
      }
    }
  }
});

chrome.tabs.onRemoved.addListener(async (tabId) => {
  try {
    await chrome.storage.session.remove(tabKey(tabId));
  } catch {
    // Ignore
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!sender || sender.id !== chrome.runtime.id) {
    return false;
  }
  if (!message || typeof message.type !== "string") {
    return false;
  }

  (async () => {
    switch (message.type) {
      case "HASHSEAL_PAGE_RESULT": {
        const tabId = sender.tab && sender.tab.id;
        if (typeof tabId !== "number" || tabId < 0) {
          sendResponse({ ok: false, error: "tab context required" });
          return;
        }
        const sanitized = sanitizeResult(message.result);
        if (!sanitized) {
          sendResponse({ ok: false, error: "invalid result payload" });
          return;
        }
        const entry = {
          path: typeof message.path === "string" ? message.path.slice(0, 512) : "page.md",
          url: typeof message.url === "string" ? message.url.slice(0, 1024) : "",
          checkedAt: Date.now(),
          result: sanitized,
        };
        await chrome.storage.session.set({ [tabKey(tabId)]: entry });
        await setTabBadge(tabId, sanitized);
        sendResponse({ ok: true });
        return;
      }

      case "HASHSEAL_CLEAR_TAB": {
        const tabId = sender.tab && sender.tab.id;
        if (typeof tabId !== "number" || tabId < 0) {
          sendResponse({ ok: false, error: "tab context required" });
          return;
        }
        await chrome.storage.session.remove(tabKey(tabId));
        await setTabBadge(tabId, null);
        sendResponse({ ok: true });
        return;
      }

      case "HASHSEAL_FETCH_RAW": {
        const tabId = sender.tab && sender.tab.id;
        if (typeof tabId !== "number" || tabId < 0) {
          sendResponse({ ok: false, error: "tab context required" });
          return;
        }
        const url = typeof message.url === "string" ? message.url : "";
        if (!RAW_GITHUB_RE.test(url)) {
          sendResponse({ ok: false, error: "disallowed raw URL" });
          return;
        }
        const res = await fetch(url, {
          method: "GET",
          credentials: "omit",
          redirect: "follow",
        });
        if (!res.ok) {
          sendResponse({ ok: false, error: `HTTP ${res.status}` });
          return;
        }
        if (!res.url || !res.url.startsWith("https://raw.githubusercontent.com/")) {
          sendResponse({ ok: false, error: "unexpected redirect origin" });
          return;
        }
        const lenHeader = res.headers.get("content-length");
        if (lenHeader && Number(lenHeader) > MAX_RAW_BYTES) {
          sendResponse({ ok: false, error: "file exceeds 2 MiB limit" });
          return;
        }
        const buf = await res.arrayBuffer();
        if (buf.byteLength > MAX_RAW_BYTES) {
          sendResponse({ ok: false, error: "file exceeds 2 MiB limit" });
          return;
        }
        const text = new TextDecoder("utf-8").decode(buf);
        sendResponse({ ok: true, text });
        return;
      }

      case "HASHSEAL_GET_TAB_RESULT": {
        const tabId = typeof message.tabId === "number" ? message.tabId : -1;
        const keys = tabId >= 0 ? [tabKey(tabId), "lastSelection"] : ["lastSelection"];
        const data = await chrome.storage.session.get(keys);
        sendResponse({
          ok: true,
          pageResult: tabId >= 0 ? data[tabKey(tabId)] || null : null,
          lastSelection: data.lastSelection || null,
        });
        return;
      }

      case "HASHSEAL_SYNC_CUSTOM_HOSTS": {
        // Only extension pages (popup/options, no sender.tab) may trigger host script sync
        if (sender.tab) {
          sendResponse({ ok: false, error: "forbidden from content script" });
          return;
        }
        await registerCustomHostScripts();
        sendResponse({ ok: true });
        return;
      }

      default:
        sendResponse({ ok: false, error: "unknown message type" });
    }
  })().catch((err) => {
    sendResponse({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  });

  return true;
});
