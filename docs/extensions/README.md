---
hashseal: "blake3:f38a280481ba74473040391ba53ba7db9c9b19d004c7bffc38245e244b5fdde2"
---
# HashSeal IDE / browser extensions

| Path | Status |
|------|--------|
| [`extensions/vscode`](../../extensions/vscode) | DiagnosticsCollection, StatusBarItem, check-on-save, single-file `checkActiveFile` |
| [`extensions/browser`](../../extensions/browser) | Chromium & Firefox MV3 — live GitHub/GitLab/Codeberg `.md` verification, context menu, Paste Check, `instruct-v2` + Unicode + Web Crypto Ed25519 `SSHSIG` |
| [`extensions/zed`](../../extensions/zed) | Zed `tasks.json` (CLI shell-out) |
| [`extensions/antigravity`](../../extensions/antigravity) | Agent host command map |

Rebuild browser bundle, manifests, and store ZIPs after `verify/js` changes:

```bash
node extensions/browser/scripts/build.js
node extensions/browser/test/bundle-vectors.test.js
node extensions/browser/test/build-package.test.js
```
