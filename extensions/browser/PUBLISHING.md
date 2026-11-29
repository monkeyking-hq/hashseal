# Publishing HashSeal Browser Extensions

## Build Reproducible Store Packages

From the monorepo root:

```bash
node extensions/browser/scripts/build.js
node extensions/browser/test/bundle-vectors.test.js
node extensions/browser/test/build-package.test.js
```

This generates:

- `extensions/browser/dist/hashseal-browser-chrome-<version>.zip` — Chromium MV3 (`background.service_worker`) for **Chrome Web Store**, **Microsoft Edge Add-ons**, **Brave**, **Opera**, and **Vivaldi**.
- `extensions/browser/dist/hashseal-browser-firefox-<version>.zip` — Firefox MV3 (`background.scripts` + `browser_specific_settings.gecko` `id: "hashseal@hashseal.ai"`, `strict_min_version: "129.0"`) for **Firefox Add-ons (AMO)**.

## Store Channels

1. **Chrome Web Store (`hashseal-browser-chrome-<version>.zip`)**
   - Use [`CHROMEWEBSTORE.md`](CHROMEWEBSTORE.md) for listing copy, permission justifications, and data-use disclosures.
   - Privacy policy URL: `https://hashseal.ai/privacy/`
   - Capture `1280×800` screenshots in Chrome before submitting.
2. **Firefox Add-ons / AMO (`hashseal-browser-firefox-<version>.zip`)**
   - All JavaScript is unminified and un-obfuscated; `lib/hashseal-verify.browser.js` is deterministically generated from `verify/js/` via `node extensions/browser/scripts/bundle-from-verify-js.js`.
   - Minimum Firefox version is `129.0` (Web Crypto `Ed25519` support).
3. **Microsoft Edge Add-ons (`hashseal-browser-chrome-<version>.zip`)**
   - Uses the exact same Chromium MV3 ZIP as Chrome Web Store.
4. **Safari (macOS / Xcode)**
   - Tracked in Gitea issue `#36` (`xcrun safari-web-extension-converter` on macOS with Apple Developer signing).
5. **DuckDuckGo Desktop Browser**
   - DuckDuckGo's standalone macOS/Windows desktop browser does not support general third-party extensions (only a curated password-manager allowlist on Windows sourced from the Chrome Web Store). No separate DuckDuckGo build target exists.

## Pre-Publish Security Checklist

- [ ] No `"key"`, `"externally_connectable"`, or `"web_accessible_resources"` in generated `manifest.json`.
- [ ] Strict CSP: `"script-src 'self'; object-src 'none'"`.
- [ ] ZIPs contain only the runtime allowlist (no `CHROMEWEBSTORE.md`, `PUBLISHING.md`, `README.md`, `scripts/`, or `test/`).
- [ ] No secrets, tokens, private keys, or personal emails in any packaged file.
- [ ] `bundle-vectors.test.js` and `build-package.test.js` pass.
