/**
 * Bundle verify/js (CommonJS + noble blake3 + Web Crypto sshsig) into a single browser IIFE.
 * Run from monorepo root:
 *   node extensions/browser/scripts/bundle-from-verify-js.js
 *
 * Copyright (c) 2026 Nathan A. Chadwick
 */
"use strict";

const fs = require("fs");
const path = require("path");

const repoRoot = path.resolve(__dirname, "../../..");
const jsRoot = path.join(repoRoot, "verify", "js");
const dest = path.join(
  repoRoot,
  "extensions",
  "browser",
  "lib",
  "hashseal-verify.browser.js"
);

const files = [
  "vendor/noble/crypto.js",
  "vendor/noble/_assert.js",
  "vendor/noble/_u64.js",
  "vendor/noble/utils.js",
  "vendor/noble/_blake.js",
  "vendor/noble/blake2s.js",
  "vendor/noble/blake3.js",
  "check.js",
  "tree.js",
  "sshsig-web.js",
];

function normalize(from, id) {
  if (!id.startsWith(".")) return id;
  const base = path.posix.dirname(from.replace(/\\/g, "/"));
  let p = path.posix.normalize(base + "/" + id);
  if (!p.endsWith(".js")) p += ".js";
  return p.replace(/^\.\//, "");
}

const out = [];
out.push(
  "/* Auto-generated from verify/js — do not edit by hand.",
  " * Run: node extensions/browser/scripts/bundle-from-verify-js.js",
  " * Copyright (c) 2026 Nathan A. Chadwick",
  " */"
);
out.push("(function (global) {");
out.push('  "use strict";');
out.push("  // Minimal Buffer polyfill for hex (browser)");
out.push('  if (typeof Buffer === "undefined") {');
out.push("    global.Buffer = {");
out.push("      from: function (u8) {");
out.push("        return {");
out.push("          toString: function (enc) {");
out.push(
  '            if (enc !== "hex") throw new Error("Buffer polyfill only supports hex");'
);
out.push('            var hex = "";');
out.push(
  '            for (var i = 0; i < u8.length; i++) hex += u8[i].toString(16).padStart(2, "0");'
);
out.push("            return hex;");
out.push("          }");
out.push("        };");
out.push("      }");
out.push("    };");
out.push("  }");
out.push("  var modules = Object.create(null);");
out.push("  function require(id) {");
out.push("    var m = modules[id];");
out.push(
  '    if (!m) throw new Error("hashseal-verify browser bundle: missing module " + id);'
);
out.push("    return m.exports;");
out.push("  }");
out.push("  function define(id, factory) {");
out.push("    var module = { exports: {} };");
out.push("    modules[id] = module;");
out.push("    factory(require, module, module.exports);");
out.push("  }");

for (const f of files) {
  const abs = path.join(jsRoot, f);
  let src = fs.readFileSync(abs, "utf8");
  src = src.replace(/require\(["'](\.\.?\/[^"']+)["']\)/g, (_m, rel) => {
    const n = normalize(f, rel);
    return "require(" + JSON.stringify(n) + ")";
  });
  const id = f.replace(/\\/g, "/");
  out.push(
    "  define(" + JSON.stringify(id) + ", function (require, module, exports) {"
  );
  out.push(src);
  out.push("  });");
}

out.push('  var check = require("check.js");');
out.push('  var tree = require("tree.js");');
out.push('  var sshsigWeb = require("sshsig-web.js");');
out.push("  function extractField(fmLines, key) {");
out.push("    var i = 0;");
out.push("    while (i < fmLines.length) {");
out.push("      var raw = fmLines[i];");
out.push("      var trimmed = raw.trim();");
out.push("      var colon = trimmed.indexOf(':');");
out.push(
  '      if (colon >= 0 && !raw.startsWith(" ") && !raw.startsWith("\\t")) {'
);
out.push("        var k = trimmed.slice(0, colon).trim();");
out.push("        if (k === key) {");
out.push("          var rest = trimmed.slice(colon + 1).trim();");
out.push(
  '          if (rest === "|" || rest === "|-" || rest === "|+" || rest === ">") {'
);
out.push("            var block = [];");
out.push("            var indent = null;");
out.push("            i += 1;");
out.push("            while (i < fmLines.length) {");
out.push("              var L = fmLines[i];");
out.push(
  '              if (L.startsWith(" ") || L.startsWith("\\t")) {'
);
out.push("                if (indent === null) {");
out.push('                  var m = L.match(/^([ \\t]+)/);');
out.push("                  indent = m ? m[1].length : 0;");
out.push("                }");
out.push("                block.push(L.slice(indent));");
out.push("                i += 1;");
out.push("                continue;");
out.push("              }");
out.push(
  '              if (L.trim() === "" && i + 1 < fmLines.length && (fmLines[i + 1].startsWith(" ") || fmLines[i + 1].startsWith("\\t"))) {'
);
out.push('                block.push("");');
out.push("                i += 1;");
out.push("                continue;");
out.push("              }");
out.push("              break;");
out.push("            }");
out.push('            var val = block.join("\\n");');
out.push('            if (rest === "|") val += "\\n";');
out.push("            return val;");
out.push("          }");
out.push('          return rest.replace(/^"|"$/g, "");');
out.push("        }");
out.push("      }");
out.push("      i += 1;");
out.push("    }");
out.push("    return null;");
out.push("  }");
out.push("  async function checkDocumentTextAsync(text, opts) {");
out.push("    opts = opts || {};");
out.push(
  "    var base = check.checkDocumentText(text, Object.assign({}, opts, { digestOnly: true }));"
);
out.push("    if (!base.ok) return base;");
out.push("    var digestOnly = Boolean(opts.digestOnly);");
out.push("    var requireSignature = Boolean(opts.requireSignature);");
out.push("    var doc = check._internal.parseDocument(text);");
out.push('    var sig = extractField(doc.fmLines, "hashseal_sig");');
out.push("    if (sig == null) return base;");
out.push("    if (digestOnly) return base;");
out.push("    var hasAllowed = opts.allowedSigners != null && String(opts.allowedSigners).trim() !== '';");
out.push("    if (!hasAllowed && !requireSignature && opts.allowedSigners == null) {");
out.push("      return Object.assign({}, base, { hasSignature: true });");
out.push("    }");
out.push('    var declaredScope = extractField(doc.fmLines, "hashseal_scope");');
out.push("    var expectedScope = opts.path || null;");
out.push(
  '    if (declaredScope != null && expectedScope != null && declaredScope !== "*" && declaredScope !== expectedScope) {'
);
out.push("      return {");
out.push("        ok: false,");
out.push('        status: "bad_signature",');
out.push("        algorithm: base.algorithm,");
out.push("        expected: base.expected,");
out.push("        actual: null,");
out.push("        signer: null,");
out.push(
  "        message: \"signature scope mismatch: signed for '\" + declaredScope + \"', checked at '\" + expectedScope + \"'\""
);
out.push("      };");
out.push("    }");
out.push(
  '    var verifyScope = declaredScope != null ? declaredScope : (expectedScope || "*");'
);
out.push("    if (opts.allowedSigners == null) {");
out.push("      return {");
out.push("        ok: false,");
out.push('        status: "unverified_signature",');
out.push("        algorithm: base.algorithm,");
out.push("        expected: base.expected,");
out.push("        actual: null,");
out.push("        signer: null,");
out.push('        message: "missing allowedSigners for signature verification"');
out.push("      };");
out.push("    }");
out.push(
  '    var sigPayload = "HASHSEAL-SIG-V2\\ndigest=" + base.actual + "\\nscope=" + verifyScope + "\\n";'
);
out.push(
  "    var res = await sshsigWeb.verifySshSigAsync(sigPayload, sig, opts.allowedSigners);"
);
out.push('    if (res.status === "good") {');
out.push("      return {");
out.push("        ok: true,");
out.push('        status: "valid",');
out.push("        algorithm: base.algorithm,");
out.push("        expected: base.expected,");
out.push("        actual: base.actual,");
out.push("        signer: res.signer || null,");
out.push("        message: null,");
out.push("        hasSignature: true");
out.push("      };");
out.push("    }");
out.push("    return {");
out.push("      ok: false,");
out.push(
  '      status: res.status === "untrusted_key" ? "untrusted_key" : "bad_signature",'
);
out.push("      algorithm: base.algorithm,");
out.push("      expected: base.expected,");
out.push("      actual: null,");
out.push("      signer: null,");
out.push('      message: res.message || "signature verification failed"');
out.push("    };");
out.push("  }");
out.push("  var api = {");
out.push("    checkDocumentText: check.checkDocumentText,");
out.push("    checkDocumentTextAsync: checkDocumentTextAsync,");
out.push("    scanSuspiciousUnicode: check.scanSuspiciousUnicode,");
out.push("    verifySshSigAsync: sshsigWeb.verifySshSigAsync,");
out.push("    parseAllowedSigners: sshsigWeb.parseAllowedSigners,");
out.push("    blake3Hex: check.blake3Hex,");
out.push("    blake3Digest: check.blake3Digest,");
out.push("    SEAL_FIELD: check.SEAL_FIELD,");
out.push("    hashTreeFileContent: tree.hashTreeFileContent,");
out.push("    verifyTreeInMemory: tree.verifyTreeInMemory");
out.push("  };");
out.push(
  '  if (typeof module !== "undefined" && module.exports) module.exports = api;'
);
out.push("  global.HashsealVerify = api;");
out.push(
  '})(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this);'
);
out.push("");

fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, out.join("\n"));
console.log("wrote", path.relative(repoRoot, dest), "bytes", fs.statSync(dest).size);

// Smoke test (Node)
delete require.cache[require.resolve(dest)];
const api = require(dest);
const d = api.blake3Digest("HASHSEAL-INSTRUCT-V2\nBODY\n# Hello\n\nAgent rules.\n");
const validSample = `---\nhashseal: "${d.qualified}"\n---\n# Hello\n\nAgent rules.\n`;
const r = api.checkDocumentText(validSample);
if (!r.ok || r.status !== "valid") {
  console.error("smoke failed", r);
  process.exit(1);
}
console.log("smoke ok:", r.status, r.actual);
