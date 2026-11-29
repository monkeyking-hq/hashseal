/**
 * Build Chromium & Firefox MV3 extension directories and store ZIPs from
 * `manifest.base.json` and an explicit runtime file allowlist.
 *
 * Usage: node extensions/browser/scripts/build.js
 * Copyright (c) 2026 Nathan A. Chadwick
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const extRoot = path.resolve(__dirname, "..");
const distDir = path.join(extRoot, "dist");

const RUNTIME_FILES = [
  "background.js",
  "content.js",
  "popup.html",
  "popup.js",
  "popup.css",
  "options.html",
  "options.js",
  "options.css",
  "lib/hashseal-verify.browser.js",
  "icons/icon16.png",
  "icons/icon48.png",
  "icons/icon128.png",
  "icons/mark.svg",
  "icons/verified.svg",
];

// 1. Refresh browser bundle from verify/js
execFileSync(
  process.execPath,
  [path.join(__dirname, "bundle-from-verify-js.js")],
  { stdio: "inherit" }
);

// 2. Load base manifest
const baseManifest = JSON.parse(
  fs.readFileSync(path.join(extRoot, "manifest.base.json"), "utf8")
);
const version = baseManifest.version;
if (!version || typeof version !== "string") {
  throw new Error("manifest.base.json missing version");
}

function buildChromeManifest(base) {
  return {
    ...base,
    background: {
      service_worker: "background.js",
    },
  };
}

function buildFirefoxManifest(base) {
  return {
    ...base,
    background: {
      scripts: ["lib/hashseal-verify.browser.js", "background.js"],
    },
    browser_specific_settings: {
      gecko: {
        id: "hashseal@hashseal.ai",
        strict_min_version: "129.0",
      },
    },
  };
}

function copyRuntimeFiles(targetDir) {
  fs.rmSync(targetDir, { recursive: true, force: true });
  fs.mkdirSync(targetDir, { recursive: true });
  for (const rel of RUNTIME_FILES) {
    const src = path.join(extRoot, rel);
    if (!fs.existsSync(src)) {
      throw new Error(`missing runtime file: ${rel}`);
    }
    const dst = path.join(targetDir, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
}

function createZip(sourceDir, zipPath) {
  fs.rmSync(zipPath, { force: true });
  const pyScript = [
    "import os, sys, zipfile",
    "src, out = sys.argv[1], sys.argv[2]",
    "files = []",
    "for root, _, names in os.walk(src):",
    "  for n in names:",
    "    p = os.path.join(root, n)",
    "    files.append((p, os.path.relpath(p, src).replace(os.sep, '/')))",
    "files.sort(key=lambda x: x[1])",
    "with zipfile.ZipFile(out, 'w', compression=zipfile.ZIP_DEFLATED) as zf:",
    "  for abs_p, rel_p in files:",
    "    zi = zipfile.ZipInfo(rel_p, date_time=(2026, 1, 1, 0, 0, 0))",
    "    zi.compress_type = zipfile.ZIP_DEFLATED",
    "    with open(abs_p, 'rb') as f:",
    "      zf.writestr(zi, f.read())",
  ].join("\n");
  execFileSync("python3", ["-c", pyScript, sourceDir, zipPath], {
    stdio: "inherit",
  });
}

function listZipEntries(zipPath) {
  const pyScript = [
    "import sys, zipfile, json",
    "with zipfile.ZipFile(sys.argv[1], 'r') as zf:",
    "  print(json.dumps(sorted(zf.namelist())))",
  ].join("\n");
  const out = execFileSync("python3", ["-c", pyScript, zipPath], {
    encoding: "utf8",
  });
  return JSON.parse(out);
}

const chromeManifest = buildChromeManifest(baseManifest);
const firefoxManifest = buildFirefoxManifest(baseManifest);

// Keep extensions/browser/manifest.json synced for direct Chrome Load Unpacked
fs.writeFileSync(
  path.join(extRoot, "manifest.json"),
  JSON.stringify(chromeManifest, null, 2) + "\n"
);

fs.mkdirSync(distDir, { recursive: true });

const targets = [
  {
    name: "chrome",
    dir: path.join(distDir, "chrome"),
    zip: path.join(distDir, `hashseal-browser-chrome-${version}.zip`),
    manifest: chromeManifest,
  },
  {
    name: "firefox",
    dir: path.join(distDir, "firefox"),
    zip: path.join(distDir, `hashseal-browser-firefox-${version}.zip`),
    manifest: firefoxManifest,
  },
];

const expectedEntries = [...RUNTIME_FILES, "manifest.json"].sort();

for (const t of targets) {
  copyRuntimeFiles(t.dir);
  fs.writeFileSync(
    path.join(t.dir, "manifest.json"),
    JSON.stringify(t.manifest, null, 2) + "\n"
  );
  createZip(t.dir, t.zip);
  const actualEntries = listZipEntries(t.zip);
  if (JSON.stringify(actualEntries) !== JSON.stringify(expectedEntries)) {
    throw new Error(
      `${t.name} ZIP allowlist mismatch:\ngot:  ${JSON.stringify(actualEntries)}\nwant: ${JSON.stringify(expectedEntries)}`
    );
  }
  console.log(
    `built ${t.name}: ${path.relative(extRoot, t.zip)} (${fs.statSync(t.zip).size} bytes)`
  );
}
