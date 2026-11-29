---
hashseal: "blake3:7dac3d2fbe005cb00691ca04f99fcbd555213e0a47ce99641a918badb2f664c4"
---
# HashSeal browser extensions (Chromium & Firefox MV3)

Offline **Manifest V3** browser extensions for **Chromium** (Chrome, Edge, Brave, Opera, Vivaldi) and **Firefox (129+)**:

- **Live forge verification:** Automatically checks sealed `.md` files on `github.com`, `raw.githubusercontent.com`, `gitlab.com`, `codeberg.org`, and opt-in self-hosted Gitea/GitLab origins.
- **Full `instruct-v2` + `signing-v2` + Unicode smuggling defense:** Pure-JS BLAKE3 + Unicode scanner + Web Crypto (`crypto.subtle`) OpenSSH Ed25519 `SSHSIG` verification against your local `allowed_signers`.
- **Context menu & Paste Check:** Right-click any selected text (`Check selection with HashSeal`) or paste multiple documents in the popup.
- **Zero telemetry:** 100% local verification; no data leaves your browser (`https://hashseal.ai/privacy/`).

**Signed, Sealed, Delivered - I'm Yours.**

## Browser Support Matrix

| Browser | Status | Target / Notes |
|---|---|---|
| Chrome / Edge / Brave / Opera / Vivaldi | Supported (MV3) | `dist/hashseal-browser-chrome-<ver>.zip` (`background.service_worker`) |
| Firefox (129+) | Supported (MV3) | `dist/hashseal-browser-firefox-<ver>.zip` (`background.scripts` + `gecko` id `hashseal@hashseal.ai`) |
| Safari | Tracked (Issue `#36`) | Requires macOS + Xcode (`xcrun safari-web-extension-converter`) |
| DuckDuckGo Desktop Browser | Not applicable | Standalone DuckDuckGo browser does not support general 3rd-party extensions |

## Build & Install (Unpacked)

1. Build the browser bundle, manifests, and store ZIPs (from monorepo root):

   ```bash
   node extensions/browser/scripts/build.js
   ```

2. **Chrome / Edge / Brave:** `chrome://extensions` → **Developer mode** → **Load unpacked** → select `extensions/browser` (or `extensions/browser/dist/chrome`).
3. **Firefox:** `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on…** → select `extensions/browser/dist/firefox/manifest.json`.

## Tests

```bash
node extensions/browser/scripts/build.js
node extensions/browser/test/bundle-vectors.test.js
node extensions/browser/test/build-package.test.js
```

Runs all `instruct-v2` (19), `signing-v2` (5), and `tree-v1` (12) vectors against the browser bundle and validates both Chromium and Firefox manifests and ZIPs.

## Layout

| Path | Role |
|---|---|
| `manifest.base.json` | Shared MV3 manifest source |
| `manifest.json` | Generated Chromium MV3 manifest for unpacked loading |
| `background.js` | Ephemeral-safe service worker / event script, context menu, badge, raw GitHub fetch proxy |
| `content.js` | Forge `.md` detector & closed-Shadow-DOM status banner / toast |
| `popup.html` / `popup.js` / `popup.css` | **This Page** status + **Paste Check** multi-doc verifier |
| `options.html` / `options.js` / `options.css` | Verification policy, `allowed_signers`, custom HTTPS Git origins |
| `lib/hashseal-verify.browser.js` | Bundled from `verify/js` (`check.js`, `tree.js`, `sshsig-web.js`, noble BLAKE3) |
| `scripts/build.js` | Generates Chromium/Firefox manifests and store ZIPs under `dist/` |
| `test/` | Vector parity (`bundle-vectors.test.js`) & package checks (`build-package.test.js`) |
| `CHROMEWEBSTORE.md` / `PUBLISHING.md` | Store listing metadata, permission justifications, and publishing guide |
