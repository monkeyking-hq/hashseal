# Chrome Web Store Listing — HashSeal

> Last Updated: 2026-11-28

## Store Listing

**Extension Name**
HashSeal

**Short Description**
Verify HashSeal-sealed AI instruction files and Markdown (BLAKE3, Unicode smuggling, Ed25519 SSHSIG) offline.

**Detailed Description**
HashSeal verifies the cryptographic integrity of AI agent instruction files (AGENTS.md, CLAUDE.md, SKILL.md) and sealed Markdown documents directly in your browser.

Key features:
- Automatic verification on GitHub, raw.githubusercontent.com, GitLab, Codeberg, and opt-in self-hosted Gitea/GitLab instances
- Pure-JS BLAKE3 instruct-v2 digest verification
- Hidden and BiDi Unicode smuggling detection (Tag characters, zero-width characters, BiDi overrides, embedded BOM)
- Offline OpenSSH Ed25519 SSHSIG (signing-v2) signature verification using Web Crypto against your local allowed_signers list
- Right-click context menu ("Check selection with HashSeal") to verify selected Markdown on any page
- Multi-document Paste Check popup for verifying multiple sealed files at once

How to use it:
1. Open any .md file on GitHub, GitLab, or Codeberg — HashSeal updates the toolbar badge and shows a status banner when a seal is present or tampered.
2. Click the HashSeal toolbar icon to inspect digests, signer identity, or paste Markdown directly into the Paste Check tab.
3. Open Options to paste your .hashseal/allowed_signers public keys, adjust Unicode smuggling policy, or grant access to self-hosted Gitea/GitLab origins.

Privacy and security:
All hashing and signature verification run 100% locally in your browser. HashSeal collects zero user data, sends no telemetry, and never transmits pasted text or keys off-device.

Support:
https://hashseal.ai/privacy/
info@hashseal.ai

**Category**
Developer Tools

**Single Purpose**
Cryptographically verify HashSeal-sealed Markdown and AI agent instruction files locally in the browser.

**Primary Language**
English

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon [REQUIRED] | 128×128 PNG | ✅ Ready | `icons/icon128.png` |
| Screenshot 1 [REQUIRED] | 1280×800 | ⬜ Capture before CWS upload | GitHub verified banner + popup |
| Screenshot 2 [RECOMMENDED] | 1280×800 | ⬜ Capture before CWS upload | Tamper & Unicode smuggling detection |
| Screenshot 3 [RECOMMENDED] | 1280×800 | ⬜ Capture before CWS upload | Options page (`allowed_signers` + custom hosts) |

## Permissions Justification

| Permission | Type | Justification |
|---|---|---|
| `storage` | `permissions` | Stores user verification preferences (`autoVerify`, `unicodePolicy`, `requireSignature`), user-supplied `allowed_signers` public keys, and approved custom Git origins in `chrome.storage.local`, and temporary per-tab verification results in `chrome.storage.session`. |
| `contextMenus` | `permissions` | Adds the "Check selection with HashSeal" context-menu item so users can verify highlighted Markdown text on any page. |
| `activeTab` | `permissions` | Reads the active tab's selection/result when the user clicks the toolbar icon or invokes the context menu. |
| `scripting` | `permissions` | Displays the isolated verification toast on tabs where the forge content script is not pre-injected, and registers user-approved custom self-hosted Gitea/GitLab origins. |
| `https://github.com/*` | `host_permissions` | Detects `.md` blob views on GitHub and displays the verification status banner. |
| `https://raw.githubusercontent.com/*` | `host_permissions` | Fetches the raw Markdown bytes of GitHub `.md` files (`credentials: "omit"`) for local BLAKE3/SSHSIG verification. |
| `https://gitlab.com/*` | `host_permissions` | Detects `.md` blob views on GitLab and fetches same-origin raw Markdown for local verification. |
| `https://codeberg.org/*` | `host_permissions` | Detects `.md` source views on Codeberg and fetches same-origin raw Markdown for local verification. |
| `https://*/*` | `optional_host_permissions` | Optional runtime-only permission requested exclusively when the user explicitly adds a self-hosted Gitea or GitLab origin in Options. |

## Privacy & Data Use

**Does the extension collect user data?** No

- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL**
https://hashseal.ai/privacy/

## Distribution

- **Visibility:** Public
- **Regions:** All regions
- **Pricing:** Free

## Developer Info

- **Publisher Name:** Nathan A. Chadwick
- **Contact Email:** info@hashseal.ai
- **Support URL / Email:** https://github.com/monkeyking-hq/hashseal/issues / info@hashseal.ai
- **Homepage URL:** https://hashseal.ai

## Version History

| Version | Date | Changes | Status |
|---|---|---|---|
| 0.7.1 | 2026-11-28 | Added live GitHub/GitLab/Codeberg verification, Web Crypto Ed25519 SSHSIG support, context menu, options page, and Firefox MV3 support | Draft |
