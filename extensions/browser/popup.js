/**
 * HashSeal browser popup — This Page tab + multi-doc Paste Check tab.
 * Never uses innerHTML with untrusted data; uses textContent + replaceChildren().
 *
 * Copyright (c) 2026 Nathan A. Chadwick
 */
"use strict";

const SAMPLE_VALID = `---
hashseal: "blake3:08a635fc990e9aedb6b0690a5feb7147a8b2673027e5635e1849fbe581d271f6"
---
# Hello

Agent rules.
`;

const SAMPLE_MISMATCH = `---
title: demo
hashseal: "blake3:0000000000000000000000000000000000000000000000000000000000000000"
---
# Demo

Evil.
`;

const DEFAULT_SETTINGS = {
  unicodePolicy: "fail",
  requireSignature: false,
  allowedSigners: "",
};

const tabPageBtn = document.getElementById("tab-page");
const tabPasteBtn = document.getElementById("tab-paste");
const panelPage = document.getElementById("panel-page");
const panelPaste = document.getElementById("panel-paste");

const pageSubtitleEl = document.getElementById("page-subtitle");
const pageSummaryEl = document.getElementById("page-summary");
const pageResultsEl = document.getElementById("page-results");
const selectionSectionEl = document.getElementById("selection-section");
const selectionResultsEl = document.getElementById("selection-results");

const docEl = document.getElementById("doc");
const pasteUnicodeEl = document.getElementById("paste-unicode");
const pasteRequireSigEl = document.getElementById("paste-require-sig");
const summaryEl = document.getElementById("summary");
const resultsEl = document.getElementById("results");

function requireApi() {
  const api = globalThis.HashsealVerify;
  if (!api || typeof api.checkDocumentTextAsync !== "function") {
    throw new Error("HashsealVerify bundle not loaded");
  }
  return api;
}

function switchTab(mode) {
  const isPage = mode === "page";
  tabPageBtn.classList.toggle("active", isPage);
  tabPageBtn.setAttribute("aria-selected", String(isPage));
  tabPasteBtn.classList.toggle("active", !isPage);
  tabPasteBtn.setAttribute("aria-selected", String(!isPage));
  panelPage.hidden = !isPage;
  panelPaste.hidden = isPage;
}

function splitDocuments(text) {
  const raw = String(text || "");
  if (!raw.trim()) return [];

  const fileHeader = /^#\s*file:\s*(.+)\s*$/im;
  if (fileHeader.test(raw)) {
    const parts = [];
    const lines = raw.split(/\r?\n/);
    let path = "pasted.md";
    let buf = [];
    const flush = () => {
      const body = buf.join("\n");
      if (body.trim()) parts.push({ path, text: body });
      buf = [];
    };
    for (const line of lines) {
      const m = line.match(/^#\s*file:\s*(.+)\s*$/i);
      if (m) {
        flush();
        path = m[1].trim() || "pasted.md";
        continue;
      }
      buf.push(line);
    }
    flush();
    return parts;
  }

  if (/^---DOC---\s*$/m.test(raw) || /^===\s*$/m.test(raw)) {
    return raw
      .split(/^---DOC---\s*$/m)
      .flatMap((chunk) => chunk.split(/^===\s*$/m))
      .map((t, i) => ({ path: `document-${i + 1}.md`, text: t }))
      .filter((d) => d.text.trim());
  }

  return [{ path: "pasted.md", text: raw }];
}

function formatStatusLabel(status) {
  if (status === "mismatch") return "MISMATCH";
  return String(status || "unknown")
    .replace(/_/g, " ")
    .toUpperCase();
}

function renderResult(entry) {
  const { path, result } = entry;
  const card = document.createElement("article");
  card.className = "card";

  const pathEl = document.createElement("div");
  pathEl.className = "path";
  pathEl.textContent = path || "document.md";
  card.appendChild(pathEl);

  const st = document.createElement("div");
  st.className = "status " + (result.status || "unknown");
  st.textContent = formatStatusLabel(result.status);
  card.appendChild(st);

  const dl = document.createElement("dl");
  const rows = [
    ["ok", String(Boolean(result.ok))],
    ["expected", result.expected || "—"],
    ["actual", result.actual || "—"],
  ];
  if (result.signer) rows.push(["signer", result.signer]);
  if (result.message) rows.push(["message", result.message]);
  if (result.algorithm) rows.push(["algorithm", result.algorithm]);
  for (const [k, v] of rows) {
    const dt = document.createElement("dt");
    dt.textContent = k;
    const dd = document.createElement("dd");
    dd.textContent = v;
    dl.appendChild(dt);
    dl.appendChild(dd);
  }
  card.appendChild(dl);
  return card;
}

function setVerifiedSummary(targetEl, message) {
  targetEl.hidden = false;
  targetEl.className = "summary ok";
  const badge = document.createElement("img");
  badge.className = "summary__badge";
  badge.src = "icons/verified.svg";
  badge.width = 20;
  badge.height = 20;
  badge.alt = "";
  const text = document.createElement("span");
  text.className = "summary__text";
  text.textContent = message;
  targetEl.replaceChildren(badge, text);
}

async function getSettings() {
  const stored = await chrome.storage.local.get(DEFAULT_SETTINGS);
  return {
    unicodePolicy: ["fail", "warn", "off"].includes(stored.unicodePolicy)
      ? stored.unicodePolicy
      : "fail",
    requireSignature: Boolean(stored.requireSignature),
    allowedSigners:
      typeof stored.allowedSigners === "string" ? stored.allowedSigners : "",
  };
}

async function loadActiveTabStatus() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const tabId = tab && typeof tab.id === "number" ? tab.id : -1;
  const resp = await chrome.runtime.sendMessage({
    type: "HASHSEAL_GET_TAB_RESULT",
    tabId,
  });

  pageResultsEl.replaceChildren();
  selectionResultsEl.replaceChildren();

  const pageResult = resp && resp.pageResult ? resp.pageResult : null;
  const lastSelection = resp && resp.lastSelection ? resp.lastSelection : null;

  if (pageResult && pageResult.result) {
    pageSubtitleEl.textContent = `Checked ${pageResult.path}`;
    const r = pageResult.result;
    if (r.ok) {
      setVerifiedSummary(
        pageSummaryEl,
        r.signer
          ? `Verified by HashSeal (${r.signer})`
          : "Verified by HashSeal — seal matches content"
      );
    } else if (r.status === "missing_seal") {
      pageSummaryEl.hidden = false;
      pageSummaryEl.className = "summary warn";
      pageSummaryEl.textContent = "Markdown file is unsealed (no hashseal front matter).";
    } else {
      pageSummaryEl.hidden = false;
      pageSummaryEl.className = "summary bad";
      pageSummaryEl.textContent = `Verification failed: ${formatStatusLabel(r.status)}`;
    }
    pageResultsEl.appendChild(renderResult(pageResult));
  } else {
    pageSubtitleEl.textContent = "No supported sealed Markdown view detected on this tab.";
    pageSummaryEl.hidden = false;
    pageSummaryEl.className = "summary warn";
    pageSummaryEl.textContent =
      "Open a Markdown file on GitHub, GitLab, Codeberg, or use Paste Check / right-click selection.";
  }

  if (lastSelection && lastSelection.result) {
    selectionSectionEl.hidden = false;
    selectionResultsEl.appendChild(renderResult(lastSelection));
  } else {
    selectionSectionEl.hidden = true;
  }
}

async function runPasteCheck() {
  const api = requireApi();
  const docs = splitDocuments(docEl.value);
  resultsEl.replaceChildren();
  summaryEl.hidden = false;

  if (docs.length === 0) {
    summaryEl.className = "summary warn";
    summaryEl.textContent = "Nothing to check — paste sealed Markdown.";
    return;
  }

  const settings = await getSettings();
  const unicodePolicy = pasteUnicodeEl.value || settings.unicodePolicy;
  const requireSignature = Boolean(pasteRequireSigEl.checked);

  const entries = [];
  for (const d of docs) {
    const result = await api.checkDocumentTextAsync(d.text, {
      path: d.path === "pasted.md" || d.path.startsWith("document-") ? null : d.path,
      unicodePolicy,
      allowedSigners: settings.allowedSigners,
      requireSignature,
    });
    entries.push({ path: d.path, result });
  }

  const failures = entries.filter((e) => !e.result.ok);
  const okCount = entries.length - failures.length;

  if (failures.length === 0) {
    const signer = entries.length === 1 ? entries[0].result.signer : null;
    setVerifiedSummary(
      summaryEl,
      entries.length === 1
        ? signer
          ? `Verified by HashSeal (${signer})`
          : "Verified by HashSeal — seal matches content"
        : `Verified by HashSeal — all ${entries.length} document(s) VALID`
    );
  } else {
    summaryEl.className = "summary bad";
    summaryEl.textContent =
      failures.length === entries.length
        ? `${failures.length} non-OK document(s) — full list below`
        : `${failures.length} non-OK / ${okCount} ok — every failure listed`;
  }

  const toShow =
    entries.length === 1 ? entries : failures.length ? failures : entries;
  for (const e of toShow) {
    resultsEl.appendChild(renderResult(e));
  }

  if (entries.length > 1 && failures.length > 0 && okCount > 0) {
    const note = document.createElement("p");
    note.className = "hint";
    note.textContent = `${okCount} other document(s) OK (not listed).`;
    resultsEl.appendChild(note);
  }
}

tabPageBtn.addEventListener("click", () => switchTab("page"));
tabPasteBtn.addEventListener("click", () => switchTab("paste"));

document.getElementById("btn-options").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

document.getElementById("btn-recheck").addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && typeof tab.id === "number") {
    try {
      await chrome.tabs.sendMessage(tab.id, { type: "HASHSEAL_RECHECK_PAGE" });
    } catch {
      // Content script not active on this tab
    }
  }
  await loadActiveTabStatus();
});

document.getElementById("btn-check").addEventListener("click", async () => {
  try {
    await runPasteCheck();
  } catch (err) {
    summaryEl.hidden = false;
    summaryEl.className = "summary bad";
    summaryEl.textContent = String(err && err.message ? err.message : err);
    resultsEl.replaceChildren();
  }
});

document.getElementById("btn-clear").addEventListener("click", () => {
  docEl.value = "";
  summaryEl.hidden = true;
  resultsEl.replaceChildren();
  docEl.focus();
});

document.getElementById("btn-sample").addEventListener("click", async () => {
  docEl.value =
    "# file: ok.md\n" +
    SAMPLE_VALID +
    "\n# file: tampered.md\n" +
    SAMPLE_MISMATCH;
  await runPasteCheck();
});

(async () => {
  const settings = await getSettings();
  pasteUnicodeEl.value = settings.unicodePolicy;
  pasteRequireSigEl.checked = settings.requireSignature;
  await loadActiveTabStatus();
})().catch((err) => {
  pageSubtitleEl.textContent = String(err && err.message ? err.message : err);
});
