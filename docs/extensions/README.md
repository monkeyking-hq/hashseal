---
hashseal: "blake3:8b7b7225683cdd1a4bcc8e535aae40e977aa3a830a405f9e3d7211be7d374980"
---
# HashSeal IDE / browser extensions

| Path | Status |
|------|--------|
| [`extensions/vscode`](../../extensions/vscode) | DiagnosticsCollection, StatusBarItem, check-on-save, single-file `checkActiveFile` |
| [`extensions/browser`](../../extensions/browser) | Chrome MV3 — paste Markdown, pure JS `instruct-v2` + Unicode check (`verify/js`) |
| [`extensions/zed`](../../extensions/zed) | Zed `tasks.json` (CLI shell-out) |
| [`extensions/antigravity`](../../extensions/antigravity) | Agent host command map |

Regenerate browser bundle after `verify/js` changes:

```bash
node extensions/browser/scripts/bundle-from-verify-js.js
```
