---
hashseal: "blake3:8710d8f63ff5485f01682c26a4e49d23697e11defe7a96d70e56cb72fc17edf3"
---
# Packaging notes

**Signed, Sealed, Delivered - I'm Yours.**

## Goals

1. Ship platform binaries (`hashseal`, `hashseal-check`) with `SHA256SUMS` verification.
2. Keep Tier-1 verify SDKs (`verify/js`, `verify/python`, `verify/go`) zero-external-dep.
3. Keep `hashseal-check` minimal: `hashseal-core/check` + `blake3` + `std` only (`cargo tree -p hashseal-check --edges normal`).

## Release & Crates.io

- **Crates.io:** `hashseal-core`, `hashseal`, `hashseal-check`, and `hashseal-wasm` are published on [crates.io](https://crates.io/crates/hashseal).
- **Gitea Actions:** [`.gitea/workflows/release-binaries.yml`](../.gitea/workflows/release-binaries.yml) builds `hashseal` + `hashseal-check`, smoke-tests `--version`, packages `.tar.gz`, and writes `SHA256SUMS`.
- **Local helper:** [`scripts/build-release.sh`](../scripts/build-release.sh) builds `--release` binaries and emits `SHA256SUMS`.
