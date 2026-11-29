/**
 * Run official instruct-v2, signing-v2, and tree-v1 vectors against the
 * generated browser bundle (`lib/hashseal-verify.browser.js`).
 *
 * Usage: node extensions/browser/test/bundle-vectors.test.js
 * Copyright (c) 2026 Nathan A. Chadwick
 */
"use strict";

const fs = require("fs");
const path = require("path");
const api = require("../lib/hashseal-verify.browser.js");

const vectorsDir = path.resolve(__dirname, "..", "..", "..", "verify", "vectors");

function assertEq(a, b, label) {
  if (a !== b) {
    throw new Error(`${label}: got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);
  }
}

async function runInstructV2() {
  const doc = JSON.parse(
    fs.readFileSync(path.join(vectorsDir, "instruct-v2.json"), "utf8")
  );
  assertEq(doc.spec, "instruct-v2", "instruct-v2 spec");
  let passed = 0;

  for (const c of doc.cases) {
    if (c.kind === "raw_digest") {
      const actual = api.blake3Digest(c.bytes_utf8).qualified;
      assertEq(actual, c.expect.digest, `${c.id} digest`);
    } else if (c.kind === "check") {
      for (const fnName of ["checkDocumentText", "checkDocumentTextAsync"]) {
        const r =
          fnName === "checkDocumentTextAsync"
            ? await api.checkDocumentTextAsync(c.text)
            : api.checkDocumentText(c.text);
        assertEq(r.ok, c.expect.ok, `${c.id} (${fnName}) ok`);
        assertEq(r.status, c.expect.status, `${c.id} (${fnName}) status`);
        if (c.expect.digest != null) {
          assertEq(r.actual, c.expect.digest, `${c.id} (${fnName}) actual digest`);
          if (r.ok) {
            assertEq(r.expected, c.expect.digest, `${c.id} (${fnName}) expected digest`);
          }
        }
        if (c.expect.expected != null) {
          assertEq(r.expected, c.expect.expected, `${c.id} (${fnName}) expected`);
        }
        if (c.expect.actual != null) {
          assertEq(r.actual, c.expect.actual, `${c.id} (${fnName}) actual`);
        }
      }
    } else {
      throw new Error(`unknown instruct-v2 kind ${c.kind}`);
    }
    passed += 1;
  }
  console.log(`instruct-v2: ${passed} passed`);
}

async function runSigningV2() {
  const doc = JSON.parse(
    fs.readFileSync(path.join(vectorsDir, "signing-v2.json"), "utf8")
  );
  assertEq(doc.spec, "signing-v2", "signing-v2 spec");
  let passed = 0;

  for (const c of doc.cases) {
    const r = await api.checkDocumentTextAsync(c.text, {
      allowedSigners: c.allowed_signers,
      path: c.path,
      requireSignature: c.require_signature,
    });
    assertEq(r.ok, c.expect.ok, `${c.id} ok (${r.status}: ${r.message})`);
    assertEq(r.status, c.expect.status, `${c.id} status (${r.message})`);
    if (c.expect.signer) {
      assertEq(r.signer, c.expect.signer, `${c.id} signer`);
    }
    passed += 1;
  }
  console.log(`signing-v2:  ${passed} passed`);
}

function runTreeV1() {
  const doc = JSON.parse(
    fs.readFileSync(path.join(vectorsDir, "tree-v1.json"), "utf8")
  );
  assertEq(doc.spec, "tree-v1", "tree-v1 spec");
  const hashOpts = {
    lineEndingsLfText: doc.line_endings_lf_text !== false,
    textExtensions: doc.text_extensions || undefined,
  };
  let passed = 0;

  for (const c of doc.cases) {
    if (c.kind === "raw_file_digest") {
      const r = api.hashTreeFileContent(c.path, c.content, hashOpts);
      assertEq(r.digest, c.expect.digest, `${c.id} digest`);
      assertEq(r.size, c.expect.size, `${c.id} size`);
    } else if (c.kind === "verify_tree") {
      const r = api.verifyTreeInMemory(c.files || {}, c.ledger_entries || [], hashOpts);
      assertEq(r.ok, c.expect.ok, `${c.id} ok`);
      assertEq(r.checked, c.expect.checked, `${c.id} checked`);
      const want = c.expect.findings || [];
      assertEq(r.findings.length, want.length, `${c.id} findings.length`);
      for (let i = 0; i < want.length; i += 1) {
        assertEq(r.findings[i].path, want[i].path, `${c.id} finding[${i}].path`);
        assertEq(r.findings[i].status, want[i].status, `${c.id} finding[${i}].status`);
        assertEq(r.findings[i].expected, want[i].expected, `${c.id} finding[${i}].expected`);
        assertEq(r.findings[i].actual, want[i].actual, `${c.id} finding[${i}].actual`);
      }
    } else {
      throw new Error(`unknown tree-v1 kind ${c.kind}`);
    }
    passed += 1;
  }
  console.log(`tree-v1:     ${passed} passed`);
}

(async () => {
  await runInstructV2();
  await runSigningV2();
  runTreeV1();
})().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
