/**
 * Validate built Chromium and Firefox MV3 manifests, icons, security invariants,
 * and ZIP contents against the strict runtime allowlist.
 *
 * Usage: node extensions/browser/test/build-package.test.js
 * Copyright (c) 2026 Nathan A. Chadwick
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const extRoot = path.resolve(__dirname, "..");
const distDir = path.join(extRoot, "dist");

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  const sig = "89504e470d0a1a0a";
  assert(buf.subarray(0, 8).toString("hex") === sig, `${filePath} is not a valid PNG`);
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function validateManifestCommon(m, label) {
  assert(m.manifest_version === 3, `${label}: manifest_version must be 3`);
  assert(typeof m.version === "string" && m.version.length > 0, `${label}: missing version`);
  assert(m.name === "HashSeal", `${label}: unexpected name ${m.name}`);

  // Anti-hijacking / anti-fingerprinting invariants
  assert(!("key" in m), `${label}: manifest must not contain key`);
  assert(
    !("externally_connectable" in m),
    `${label}: manifest must not contain externally_connectable`
  );
  assert(
    !("web_accessible_resources" in m),
    `${label}: manifest must not contain web_accessible_resources`
  );
  assert(
    m.content_security_policy &&
      m.content_security_policy.extension_pages === "script-src 'self'; object-src 'none'",
    `${label}: unexpected extension_pages CSP`
  );

  // Icons exist and match exact pixel dimensions
  for (const [sizeStr, relPath] of Object.entries(m.icons || {})) {
    const abs = path.join(extRoot, relPath);
    assert(fs.existsSync(abs), `${label}: missing icon ${relPath}`);
    const dims = readPngDimensions(abs);
    const sz = Number(sizeStr);
    assert(
      dims.width === sz && dims.height === sz,
      `${label}: icon ${relPath} is ${dims.width}x${dims.height}, expected ${sz}x${sz}`
    );
  }
}

function listZip(zipPath) {
  const out = execFileSync(
    "python3",
    [
      "-c",
      "import sys, zipfile, json; print(json.dumps(sorted(zipfile.ZipFile(sys.argv[1]).namelist())))",
      zipPath,
    ],
    { encoding: "utf8" }
  );
  return JSON.parse(out);
}

const chromeDir = path.join(distDir, "chrome");
const firefoxDir = path.join(distDir, "firefox");

const chromeManifest = JSON.parse(
  fs.readFileSync(path.join(chromeDir, "manifest.json"), "utf8")
);
const firefoxManifest = JSON.parse(
  fs.readFileSync(path.join(firefoxDir, "manifest.json"), "utf8")
);
const unpackedManifest = JSON.parse(
  fs.readFileSync(path.join(extRoot, "manifest.json"), "utf8")
);

validateManifestCommon(chromeManifest, "chrome");
validateManifestCommon(firefoxManifest, "firefox");
validateManifestCommon(unpackedManifest, "unpacked");

assert(
  chromeManifest.background && chromeManifest.background.service_worker === "background.js",
  "chrome: expected background.service_worker"
);
assert(
  Array.isArray(firefoxManifest.background && firefoxManifest.background.scripts) &&
    firefoxManifest.background.scripts.includes("background.js") &&
    firefoxManifest.background.scripts.includes("lib/hashseal-verify.browser.js"),
  "firefox: expected background.scripts"
);
assert(
  firefoxManifest.browser_specific_settings &&
    firefoxManifest.browser_specific_settings.gecko &&
    firefoxManifest.browser_specific_settings.gecko.id === "hashseal@hashseal.ai",
  "firefox: expected gecko id"
);

const version = chromeManifest.version;
const forbidden = ["CHROMEWEBSTORE.md", "PUBLISHING.md", "README.md", "scripts/", "store-assets/", "test/"];

for (const target of ["chrome", "firefox"]) {
  const zipPath = path.join(distDir, `hashseal-browser-${target}-${version}.zip`);
  assert(fs.existsSync(zipPath), `missing ZIP ${zipPath}`);
  const entries = listZip(zipPath);
  for (const bad of forbidden) {
    assert(
      !entries.some((e) => e.includes(bad)),
      `${target} ZIP contains forbidden entry matching ${bad}`
    );
  }
}

console.log(`build-package.test.js: all checks passed (v${version})`);
