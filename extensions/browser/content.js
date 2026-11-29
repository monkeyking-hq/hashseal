/**
 * HashSeal MV3 content script.
 * Auto-verifies sealed Markdown files on GitHub, GitLab, Codeberg, and approved
 * custom Gitea/GitLab hosts using a closed Shadow DOM banner (anti-defacement).
 *
 * Copyright (c) 2026 Nathan A. Chadwick
 */
"use strict";

(() => {
  if (globalThis.__hashsealContentLoaded) return;
  globalThis.__hashsealContentLoaded = true;

  const BANNER_HOST_ID = "hashseal-ext-banner-host";
  const TOAST_HOST_ID = "hashseal-ext-toast-host";
  const MAX_RAW_BYTES = 2 * 1024 * 1024;
  const DEFAULT_SETTINGS = {
    autoVerify: true,
    unicodePolicy: "fail",
    requireSignature: false,
    allowedSigners: "",
  };

  let lastCheckedHref = "";
  let checkSeq = 0;

  function removeBanner() {
    const existing = document.getElementById(BANNER_HOST_ID);
    if (existing) existing.remove();
  }

  function removeToast() {
    const existing = document.getElementById(TOAST_HOST_ID);
    if (existing) existing.remove();
  }

  /**
   * Determine if current location is a supported Markdown blob/raw page.
   * Constructs raw fetch target strictly from validated location.pathname regexes.
   */
  function parseMarkdownTarget(loc) {
    const host = loc.hostname.toLowerCase();
    const pathname = loc.pathname;

    if (host === "raw.githubusercontent.com") {
      const m = pathname.match(/^\/[^/]+\/[^/]+\/[^/]+\/(.+\.(?:md|markdown))$/i);
      if (!m) return null;
      return { kind: "dom-raw", path: decodeURIComponent(m[1]) };
    }

    if (host === "github.com") {
      const m = pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+\.(?:md|markdown))$/i);
      if (!m) return null;
      const [, owner, repo, ref, filePath] = m;
      return {
        kind: "github-raw",
        path: decodeURIComponent(filePath),
        rawUrl: `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${filePath}`,
      };
    }

    // GitLab (gitlab.com or self-hosted GitLab)
    const gl = pathname.match(/^(\/.+?)\/-\/blob\/([^/]+)\/(.+\.(?:md|markdown))$/i);
    if (gl) {
      const [, prefix, ref, filePath] = gl;
      return {
        kind: "same-origin-raw",
        path: decodeURIComponent(filePath),
        rawUrl: `${loc.origin}${prefix}/-/raw/${ref}/${filePath}`,
      };
    }

    // Gitea / Forgejo / Codeberg
    const gt = pathname.match(
      /^\/([^/]+)\/([^/]+)\/src\/(?:branch|commit|tag)\/([^/]+)\/(.+\.(?:md|markdown))$/i
    );
    if (gt) {
      const [, owner, repo, ref, filePath] = gt;
      const seg = pathname.includes("/src/commit/")
        ? "commit"
        : pathname.includes("/src/tag/")
          ? "tag"
          : "branch";
      return {
        kind: "same-origin-raw",
        path: decodeURIComponent(filePath),
        rawUrl: `${loc.origin}/${owner}/${repo}/raw/${seg}/${ref}/${filePath}`,
      };
    }

    // Direct raw view on Codeberg / Gitea / GitLab
    if (
      /^\/[^/]+\/[^/]+\/raw\/(?:branch|commit|tag)\/[^/]+\/.+\.(?:md|markdown)$/i.test(pathname) ||
      /^\/.+\/-\/raw\/[^/]+\/.+\.(?:md|markdown)$/i.test(pathname)
    ) {
      const parts = pathname.split("/");
      return {
        kind: "dom-raw",
        path: decodeURIComponent(parts.slice(5).join("/") || parts[parts.length - 1]),
      };
    }

    return null;
  }

  async function fetchRawText(target) {
    if (target.kind === "dom-raw") {
      const pre = document.querySelector("pre");
      return pre ? pre.textContent || "" : document.body ? document.body.innerText || "" : "";
    }

    if (target.kind === "github-raw") {
      const resp = await chrome.runtime.sendMessage({
        type: "HASHSEAL_FETCH_RAW",
        url: target.rawUrl,
      });
      if (!resp || !resp.ok) {
        throw new Error((resp && resp.error) || "failed to fetch raw file");
      }
      return resp.text;
    }

    if (target.kind === "same-origin-raw") {
      const res = await fetch(target.rawUrl, {
        method: "GET",
        credentials: "same-origin",
        redirect: "follow",
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      if (!res.url || new URL(res.url).origin !== location.origin) {
        throw new Error("unexpected redirect origin");
      }
      const lenHeader = res.headers.get("content-length");
      if (lenHeader && Number(lenHeader) > MAX_RAW_BYTES) {
        throw new Error("file exceeds 2 MiB limit");
      }
      const buf = await res.arrayBuffer();
      if (buf.byteLength > MAX_RAW_BYTES) {
        throw new Error("file exceeds 2 MiB limit");
      }
      return new TextDecoder("utf-8").decode(buf);
    }

    throw new Error("unsupported target kind");
  }

  function formatStatusBadge(result) {
    if (result.ok) {
      return result.signer ? `VERIFIED (${result.signer})` : "VALID";
    }
    return String(result.status || "error").toUpperCase();
  }

  function renderBanner(path, result) {
    removeBanner();
    // Do not clutter unsealed plain Markdown pages unless signature was required
    if (result.status === "missing_seal") return;

    const host = document.createElement("div");
    host.id = BANNER_HOST_ID;
    host.style.cssText =
      "position:fixed;top:14px;right:14px;z-index:2147483646;pointer-events:auto;";
    const shadow = host.attachShadow({ mode: "closed" });

    const style = document.createElement("style");
    style.textContent = `
      .hs-banner {
        font-family: system-ui, -apple-system, Segoe UI, sans-serif;
        font-size: 13px;
        line-height: 1.4;
        color: #e7ecf3;
        background: #0b0e14;
        border: 1px solid #2a3548;
        border-left: 4px solid #5b9fd4;
        border-radius: 8px;
        padding: 10px 12px;
        width: 340px;
        max-width: calc(100vw - 28px);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
      }
      .hs-banner.ok { border-left-color: #3dd68c; }
      .hs-banner.bad { border-left-color: #f07178; }
      .hs-banner.uni { border-left-color: #e36209; }
      .hs-banner.sig { border-left-color: #e6b450; }
      .hs-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .hs-title {
        font-weight: 650;
        font-size: 12px;
        letter-spacing: 0.02em;
      }
      .hs-banner.ok .hs-title { color: #3dd68c; }
      .hs-banner.bad .hs-title { color: #f07178; }
      .hs-banner.uni .hs-title { color: #ff9f43; }
      .hs-banner.sig .hs-title { color: #e6b450; }
      .hs-path {
        margin-top: 3px;
        font-family: ui-monospace, Consolas, monospace;
        font-size: 11px;
        color: #8b9bb4;
        word-break: break-all;
      }
      .hs-msg {
        margin-top: 4px;
        font-size: 12px;
        color: #e7ecf3;
        word-break: break-word;
      }
      details {
        margin-top: 6px;
        font-size: 11px;
        color: #8b9bb4;
      }
      summary {
        cursor: pointer;
        user-select: none;
        color: #5b9fd4;
      }
      .hs-dl {
        margin: 6px 0 0;
        font-family: ui-monospace, Consolas, monospace;
        font-size: 10px;
        word-break: break-all;
      }
      .hs-dl div { margin-top: 2px; }
      button.hs-close {
        background: transparent;
        border: none;
        color: #8b9bb4;
        cursor: pointer;
        font-size: 16px;
        line-height: 1;
        padding: 0 2px;
      }
      button.hs-close:hover { color: #e7ecf3; }
    `;

    let tone = "bad";
    if (result.ok) tone = "ok";
    else if (result.status === "suspicious_unicode") tone = "uni";
    else if (
      result.status === "missing_signature" ||
      result.status === "bad_signature" ||
      result.status === "untrusted_key" ||
      result.status === "unverified_signature"
    ) {
      tone = "sig";
    }

    const box = document.createElement("div");
    box.className = `hs-banner ${tone}`;

    const top = document.createElement("div");
    top.className = "hs-top";

    const title = document.createElement("span");
    title.className = "hs-title";
    title.textContent = `HashSeal: ${formatStatusBadge(result)}`;

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "hs-close";
    closeBtn.setAttribute("aria-label", "Dismiss HashSeal banner");
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", () => host.remove());

    top.appendChild(title);
    top.appendChild(closeBtn);
    box.appendChild(top);

    const pathEl = document.createElement("div");
    pathEl.className = "hs-path";
    pathEl.textContent = path;
    box.appendChild(pathEl);

    if (result.message) {
      const msgEl = document.createElement("div");
      msgEl.className = "hs-msg";
      msgEl.textContent = result.message;
      box.appendChild(msgEl);
    }

    if (result.expected || result.actual) {
      const details = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = "Digests";
      const dl = document.createElement("div");
      dl.className = "hs-dl";
      if (result.expected) {
        const exp = document.createElement("div");
        exp.textContent = `expected: ${result.expected}`;
        dl.appendChild(exp);
      }
      if (result.actual) {
        const act = document.createElement("div");
        act.textContent = `actual:   ${result.actual}`;
        dl.appendChild(act);
      }
      details.appendChild(summary);
      details.appendChild(dl);
      box.appendChild(details);
    }

    shadow.appendChild(style);
    shadow.appendChild(box);
    document.documentElement.appendChild(host);
  }

  function renderToast(payload) {
    removeToast();
    const host = document.createElement("div");
    host.id = TOAST_HOST_ID;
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

    const tone = payload.ok
      ? "ok"
      : payload.status === "missing_seal"
        ? "warn"
        : "bad";
    const box = document.createElement("div");
    box.className = `toast ${tone}`;

    const body = document.createElement("div");
    body.className = "body";
    const title = document.createElement("div");
    title.className = "title";
    title.textContent = payload.title || "HashSeal";
    body.appendChild(title);
    if (payload.detail) {
      const detail = document.createElement("div");
      detail.className = "detail";
      detail.textContent = payload.detail;
      body.appendChild(detail);
    }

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

  async function verifyCurrentPage(force = false) {
    const href = location.href;
    if (!force && href === lastCheckedHref) return;
    lastCheckedHref = href;
    const seq = ++checkSeq;

    const target = parseMarkdownTarget(location);
    if (!target) {
      removeBanner();
      try {
        await chrome.runtime.sendMessage({ type: "HASHSEAL_CLEAR_TAB" });
      } catch {
        // Ignore
      }
      return;
    }

    const settings = await chrome.storage.local.get(DEFAULT_SETTINGS);
    if (!force && settings.autoVerify === false) {
      removeBanner();
      return;
    }

    const rawText = await fetchRawText(target);
    if (seq !== checkSeq) return;

    const api = globalThis.HashsealVerify;
    if (!api || typeof api.checkDocumentTextAsync !== "function") {
      throw new Error("HashsealVerify bundle unavailable");
    }

    const result = await api.checkDocumentTextAsync(rawText, {
      path: target.path,
      unicodePolicy: ["fail", "warn", "off"].includes(settings.unicodePolicy)
        ? settings.unicodePolicy
        : "fail",
      allowedSigners:
        typeof settings.allowedSigners === "string"
          ? settings.allowedSigners
          : "",
      requireSignature: Boolean(settings.requireSignature),
    });

    if (seq !== checkSeq) return;

    await chrome.runtime.sendMessage({
      type: "HASHSEAL_PAGE_RESULT",
      path: target.path,
      url: href,
      result,
    });

    renderBanner(target.path, result);
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!sender || sender.id !== chrome.runtime.id) return false;
    if (!message || typeof message.type !== "string") return false;

    if (message.type === "HASHSEAL_SHOW_TOAST" && message.payload) {
      renderToast(message.payload);
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === "HASHSEAL_RECHECK_PAGE") {
      (async () => {
        await verifyCurrentPage(true);
        sendResponse({ ok: true });
      })().catch((err) => {
        sendResponse({
          ok: false,
          error: err && err.message ? err.message : String(err),
        });
      });
      return true;
    }

    return false;
  });

  // Handle GitHub Turbo / SPA navigation
  const scheduleCheck = () => {
    verifyCurrentPage(false).catch(() => {
      // Ignore transient navigation or network errors on non-raw pages
    });
  };

  window.addEventListener("turbo:load", scheduleCheck);
  window.addEventListener("popstate", scheduleCheck);

  let observedHref = location.href;
  const observer = new MutationObserver(() => {
    if (location.href !== observedHref) {
      observedHref = location.href;
      scheduleCheck();
    }
  });
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  }

  scheduleCheck();
})();
