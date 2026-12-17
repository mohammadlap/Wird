/* ==========================================================================
   WIRD | وِرد — Zero-Dependency Production Build Script
   Generates a clean, verified, deploy-ready ./dist directory:
   - Safely minifies CSS (state-machine preserving strings & calc() math)
   - Compacts HTML & manifest.json while validating every local asset path
   - Syntax-checks all 37 JS scripts + service-worker.js & audits for secrets
   - Packages Netlify configuration (dist/netlify.toml + dist/_redirects)
   ========================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function listFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}

// Token-safe CSS minifier: strips comments outside quotes and compacts whitespace
// while carefully preserving spaces around punctuation/math operators inside values.
function minifyCssSafely(css) {
  let out = '';
  let inSingle = false;
  let inDouble = false;
  let inComment = false;

  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    const next = css[i + 1];

    if (inComment) {
      if (ch === '*' && next === '/') {
        inComment = false;
        i++;
      }
      continue;
    }
    if (!inSingle && !inDouble && ch === '/' && next === '*') {
      inComment = true;
      i++;
      continue;
    }
    if (!inDouble && ch === "'" && css[i - 1] !== '\\') {
      inSingle = !inSingle;
      out += ch;
      continue;
    }
    if (!inSingle && ch === '"' && css[i - 1] !== '\\') {
      inDouble = !inDouble;
      out += ch;
      continue;
    }
    if (inSingle || inDouble) {
      out += ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (out.length && !/\s/.test(out[out.length - 1])) {
        out += ' ';
      }
      continue;
    }
    out += ch;
  }

  // Safely tighten only unambiguous delimiters outside strings
  let finalCss = '';
  inSingle = false;
  inDouble = false;
  for (let i = 0; i < out.length; i++) {
    const ch = out[i];
    if (!inDouble && ch === "'" && out[i - 1] !== '\\') inSingle = !inSingle;
    else if (!inSingle && ch === '"' && out[i - 1] !== '\\') inDouble = !inDouble;

    if (!inSingle && !inDouble && ch === ' ') {
      const prev = finalCss[finalCss.length - 1] || '';
      const next = out[i + 1] || '';
      if ('{};,'.includes(prev) || '{};'.includes(next)) {
        continue;
      }
    }
    if (!inSingle && !inDouble && ch === '}' && finalCss.endsWith(';')) {
      finalCss = finalCss.slice(0, -1);
    }
    finalCss += ch;
  }

  // Validate balanced braces & closed strings
  let depth = 0;
  inSingle = false;
  inDouble = false;
  for (let i = 0; i < finalCss.length; i++) {
    const ch = finalCss[i];
    if (!inDouble && ch === "'" && finalCss[i - 1] !== '\\') inSingle = !inSingle;
    else if (!inSingle && ch === '"' && finalCss[i - 1] !== '\\') inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        assert.ok(depth >= 0, 'Unbalanced } after CSS minification');
      }
    }
  }
  assert.equal(inSingle, false, 'Unclosed single quote after CSS minification');
  assert.equal(inDouble, false, 'Unclosed double quote after CSS minification');
  assert.equal(depth, 0, 'Unbalanced braces after CSS minification');

  return finalCss.trim();
}

function compactHtmlSafely(html) {
  // Preserve inline <script> blocks byte-for-byte while trimming standalone HTML comments & blank lines
  const parts = html.split(/(<script\b[\s\S]*?<\/script>)/gi);
  return parts
    .map((part, idx) => {
      if (idx % 2 === 1) return part; // inline script untouched
      return part
        .replace(/<!--[\s\S]*?-->/g, '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
        .join('\n');
    })
    .join('\n')
    .trim() + '\n';
}

function assertNoSecretsOrDebug(relPath, content) {
  const isVendor = relPath.startsWith('js/vendor/');
  const checks = [
    { name: 'debug console.log', re: /\bconsole\.log\s*\(/, skipVendor: true },
    { name: 'TODO/FIXME marker', re: /\b(?:TODO|FIXME)\b/, skipVendor: true },
    { name: 'dummy placeholder', re: /\blorem ipsum\b/i, skipVendor: true },
    {
      name: 'sensitive secret/key',
      re: /(?:Bearer\s+[A-Za-z0-9\-_.=]+|AIza[0-9A-Za-z\-_]{20,}|sk-[A-Za-z0-9]{20,}|FIREBASE_TOKEN|SUPABASE_SERVICE_ROLE|sb_secret_[A-Za-z0-9_-]{10,}|sbp_[A-Za-z0-9]{15,}|GOCSPX-[A-Za-z0-9_-]{10,})/
    }
  ];
  for (const chk of checks) {
    if (isVendor && chk.skipVendor) continue;
    assert.equal(chk.re.test(content), false, `Security/Debug check failed (${chk.name}) in ${relPath}`);
  }
}

console.log('=== WIRD | وِرد — Building Production Package (./dist) ===');

// 1. Reset dist directory
fs.rmSync(DIST, { recursive: true, force: true });
ensureDir(DIST);

let totalRawBytes = 0;
let totalDistBytes = 0;

// 2. Build CSS
const cssDir = path.join(ROOT, 'css');
ensureDir(path.join(DIST, 'css'));
let cssRawSum = 0;
let cssDistSum = 0;
for (const file of fs.readdirSync(cssDir)) {
  if (!file.endsWith('.css')) continue;
  const raw = fs.readFileSync(path.join(cssDir, file), 'utf8');
  const minified = minifyCssSafely(raw);
  assertNoSecretsOrDebug(`css/${file}`, minified);
  fs.writeFileSync(path.join(DIST, 'css', file), minified, 'utf8');
  cssRawSum += Buffer.byteLength(raw);
  cssDistSum += Buffer.byteLength(minified);
  totalRawBytes += Buffer.byteLength(raw);
  totalDistBytes += Buffer.byteLength(minified);
}

// 3. Validate & Package JS + Data + Service Worker
for (const folder of ['data', 'js']) {
  const srcFolder = path.join(ROOT, folder);
  for (const fullPath of listFiles(srcFolder)) {
    const rel = path.relative(ROOT, fullPath).replace(/\\/g, '/');
    const code = fs.readFileSync(fullPath, 'utf8');
    new vm.Script(code, { filename: rel });
    assertNoSecretsOrDebug(rel, code);
    const dest = path.join(DIST, rel);
    ensureDir(path.dirname(dest));
    fs.writeFileSync(dest, code, 'utf8');
    const bytes = Buffer.byteLength(code);
    totalRawBytes += bytes;
    totalDistBytes += bytes;
  }
}

const swCode = fs.readFileSync(path.join(ROOT, 'service-worker.js'), 'utf8');
new vm.Script(swCode, { filename: 'service-worker.js' });
assertNoSecretsOrDebug('service-worker.js', swCode);
fs.writeFileSync(path.join(DIST, 'service-worker.js'), swCode, 'utf8');
totalRawBytes += Buffer.byteLength(swCode);
totalDistBytes += Buffer.byteLength(swCode);

// 4. Compact & Verify manifest.json
const manifestRaw = fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8');
const manifestObj = JSON.parse(manifestRaw);
const manifestCompact = JSON.stringify(manifestObj);
fs.writeFileSync(path.join(DIST, 'manifest.json'), manifestCompact, 'utf8');
totalRawBytes += Buffer.byteLength(manifestRaw);
totalDistBytes += Buffer.byteLength(manifestCompact);

// 5. Copy static visual assets (icons + banner SVGs)
for (const fullPath of listFiles(path.join(ROOT, 'assets'))) {
  const rel = path.relative(ROOT, fullPath).replace(/\\/g, '/');
  const dest = path.join(DIST, rel);
  ensureDir(path.dirname(dest));
  fs.copyFileSync(fullPath, dest);
  const sz = fs.statSync(fullPath).size;
  totalRawBytes += sz;
  totalDistBytes += sz;
}

// 6. Compact HTML pages & verify every local href/src in dist
for (const htmlFile of ['index.html', '404.html', 'offline.html', 'privacy.html']) {
  const raw = fs.readFileSync(path.join(ROOT, htmlFile), 'utf8');
  const compacted = compactHtmlSafely(raw);
  assertNoSecretsOrDebug(htmlFile, compacted);
  fs.writeFileSync(path.join(DIST, htmlFile), compacted, 'utf8');
  totalRawBytes += Buffer.byteLength(raw);
  totalDistBytes += Buffer.byteLength(compacted);

  // Verify every local relative src="..." / href="..." points to a real file in dist
  const attrMatches = [...compacted.matchAll(/(?:src|href)=["'](\.\/[^"'#?]+)["']/g)];
  for (const m of attrMatches) {
    const refRel = m[1].replace(/^\.\//, '');
    assert.ok(fs.existsSync(path.join(DIST, refRel)), `Broken local ref ${m[1]} in dist/${htmlFile}`);
  }
}

// 7. Copy _redirects & produce standalone dist/netlify.toml (publish = ".")
const redirectsRaw = fs.readFileSync(path.join(ROOT, '_redirects'), 'utf8');
fs.writeFileSync(path.join(DIST, '_redirects'), redirectsRaw, 'utf8');

const rootNetlify = fs.readFileSync(path.join(ROOT, 'netlify.toml'), 'utf8');
const distNetlify = rootNetlify
  .replace(/command\s*=\s*"[^"]*"\r?\n\s*/g, '')
  .replace(/publish\s*=\s*"dist"/g, 'publish = "."');
fs.writeFileSync(path.join(DIST, 'netlify.toml'), distNetlify, 'utf8');

// 8. Final Audit of Manifest Icons, Shortcuts & SW APP_SHELL_ASSETS inside dist/
for (const icon of manifestObj.icons || []) {
  const iconRel = icon.src.replace(/^\.\//, '');
  assert.ok(fs.existsSync(path.join(DIST, iconRel)), `Missing manifest icon in dist: ${icon.src}`);
}
for (const sc of manifestObj.shortcuts || []) {
  const targetPage = (sc.url || '').split('#')[0].replace(/^\.\//, '') || 'index.html';
  assert.ok(fs.existsSync(path.join(DIST, targetPage)), `Missing shortcut target in dist: ${sc.url}`);
}

const assetsMatch = swCode.match(/APP_SHELL_ASSETS\s*=\s*\[([\s\S]*?)\]/);
assert.ok(assetsMatch, 'Missing APP_SHELL_ASSETS in service-worker.js');
const swAssets = [...assetsMatch[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]);
for (const asset of swAssets) {
  if (asset === './') continue;
  const rel = asset.replace(/^\.\//, '');
  assert.ok(fs.existsSync(path.join(DIST, rel)), `Missing SW precache asset in dist: ${asset}`);
}

const distFiles = listFiles(DIST);
const cssSavingPct = cssRawSum ? Math.round(((cssRawSum - cssDistSum) / cssRawSum) * 100) : 0;
console.log(`CSS minified: ${cssRawSum} B -> ${cssDistSum} B (-${cssSavingPct}%)`);
console.log(`Service Worker precache entries verified in dist: ${swAssets.length}`);
console.log(`Manifest icons verified in dist: ${(manifestObj.icons || []).length}`);
console.log(`Production build complete: ${distFiles.length} files, ${(totalDistBytes / 1024).toFixed(1)} KB total.`);
