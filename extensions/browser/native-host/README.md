---
hashseal: "blake3:77d8bd2e58638cdc34c69b7246916f4f163d762802dd0b304c366d5eb7b9ef2a"
---
# Optional native messaging host

**Default browser check does not need this** — pure JS in the popup is enough for instruct seals.

Wire a native host only when you want the extension to call **`hashseal-check` / `hashseal`** for tree verify or signed bundles.

## Manifest

Copy `com.hashseal.native.json` and set:

- `path` — absolute path to a host executable (script that reads Chrome native messaging frames and runs CLI)
- `allowed_origins` — your extension ID after load unpacked

Register per Chrome docs for your OS (registry on Windows, JSON under `NativeMessagingHosts` on macOS/Linux).

## Host contract (suggested)

stdin/stdout Chrome native messaging protocol. Request JSON examples:

```json
{ "cmd": "check", "root": "C:/path/to/project" }
{ "cmd": "check_file", "path": "C:/path/to/AGENTS.md" }
```

Response:

```json
{ "ok": true, "exitCode": 0, "stdout": "..." }
```

Not implemented in-repo — this folder is a **stub** so packaging can grow without redesign.
