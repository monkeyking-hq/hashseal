---
hashseal: "blake3:a33752403dfeb5dcf584445a0022e6c08881888ff2ee1fc713d2a983467deb27"
---
# HashSeal skill — Grok

Grok / xAI oriented skill pack. Primary document: [`SKILL.md`](./SKILL.md).

**Signed, Sealed, Delivered - I'm Yours.**

Teaches agents to:

- Treat sealed instruct files as authoritative
- Re-seal after intentional edits (`hashseal seal --instruct`)
- Run `hashseal check` / `hashseal-check` before ship
- **Never strip** `hashseal` / `hashseal_sig` / `hashseal_key_id`
- List every non-OK path with digests on failure

See also monorepo [`skills/README.md`](../README.md).
