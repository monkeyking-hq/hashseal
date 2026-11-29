---
layout: default
title: Privacy Policy
permalink: /privacy/
---

# HashSeal Browser Extension Privacy Policy

**Effective Date:** 2026-11-28

HashSeal ("the extension") verifies cryptographic integrity seals (`instruct-v2`), Unicode smuggling checks, and OpenSSH Ed25519 signatures (`signing-v2`) for Markdown files directly inside your browser.

## 1. Local-Only Verification — Zero Data Collection

- **No telemetry, analytics, or tracking:** The HashSeal browser extension does not include any analytics, crash reporting, fingerprinting, or advertising SDKs.
- **No HashSeal backend calls:** All BLAKE3 hashing, Unicode scanning, and Ed25519 signature verification run 100% locally in your browser using bundled JavaScript and Web Crypto (`crypto.subtle`).
- **No data transmitted to HashSeal:** The extension never sends page contents, pasted Markdown, URLs, or `allowed_signers` keys to HashSeal servers or any third party.

## 2. Network Requests

When you view a Markdown file on a supported code-hosting forge (`github.com`, `raw.githubusercontent.com`, `gitlab.com`, `codeberg.org`, or an optional HTTPS host you explicitly grant in Options), the extension fetches only the raw Markdown file directly from that forge so it can compute its local digest:

- GitHub raw fetches (`raw.githubusercontent.com`) use `credentials: "omit"`.
- Same-origin GitLab, Codeberg, and custom Gitea/GitLab fetches stay strictly on the active origin.

## 3. Local Browser Storage

The extension uses `chrome.storage.local` solely to persist your configuration preferences (`autoVerify`, `unicodePolicy`, `requireSignature`), your optional `allowed_signers` public key list, and any custom HTTPS origins you approve. It uses `chrome.storage.session` solely in memory to hold the verification status of open tabs until the browser closes.

## 4. Contact

- General inquiries: [info@hashseal.ai](mailto:info@hashseal.ai)
- Security reports: [security@hashseal.ai](mailto:security@hashseal.ai)
