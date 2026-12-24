import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  evaluatePrecache,
  inspectPrecache,
  extractCssMediaRefs,
  findForeignAppChunks,
  parseHomeRefManifest,
  parsePrecached,
} from "../verify-sw-precache.mjs";

test("parsePrecached は _next/static を一意化して相対パスにする", () => {
  const { paths, relative } = parsePrecached(
    '["_next/static/chunks/a.js","_next/static/chunks/a.js"]',
  );
  assert.deepEqual(paths, ["_next/static/chunks/a.js"]);
  assert.ok(relative.has("static/chunks/a.js"));
});

test("parseHomeRefManifest は chunks と css を取る", () => {
  const { chunks, cssFiles } = parseHomeRefManifest(
    'static/chunks/app/page-1.js","static/css/x.css"',
  );
  assert.deepEqual(chunks, ["static/chunks/app/page-1.js"]);
  assert.deepEqual(cssFiles, ["static/css/x.css"]);
});

test("extractCssMediaRefs は url から media を取る", () => {
  const refs = extractCssMediaRefs(
    'url(/_next/static/media/font.woff2) url("/_next/static/media/a.woff2")',
  );
  assert.deepEqual([...refs].sort(), [
    "static/media/a.woff2",
    "static/media/font.woff2",
  ]);
});

test("findForeignAppChunks は layout/page 以外の app チャンクを返す", () => {
  const foreign = findForeignAppChunks(
    new Set([
      "static/chunks/app/page-1.js",
      "static/chunks/app/layout-2.js",
      "static/chunks/app/settings-9.js",
      "static/chunks/main-app.js",
    ]),
  );
  assert.deepEqual(foreign, ["static/chunks/app/settings-9.js"]);
});

test("evaluatePrecache は充足時に合格", () => {
  const ok = evaluatePrecache({
    precachedCount: 2,
    maxCount: 30,
    refChunks: ["static/chunks/app/page-1.js"],
    precachedSet: new Set([
      "static/chunks/app/page-1.js",
      "static/css/x.css",
      "static/media/f.woff2",
    ]),
    cssFiles: ["static/css/x.css"],
    mediaRefs: new Set(["static/media/f.woff2"]),
    missingCssFiles: [],
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.missing.length, 0);
  assert.equal(ok.missingCssInPrecache.length, 0);
  assert.equal(ok.foreignAppChunks.length, 0);
});

test("evaluatePrecache は CSS が precache に無いと不合格", () => {
  const fail = evaluatePrecache({
    precachedCount: 1,
    maxCount: 30,
    refChunks: ["static/chunks/app/page-1.js"],
    precachedSet: new Set(["static/chunks/app/page-1.js"]),
    cssFiles: ["static/css/x.css"],
    mediaRefs: new Set(),
    missingCssFiles: [],
  });
  assert.equal(fail.ok, false);
  assert.deepEqual(fail.missingCssInPrecache, ["static/css/x.css"]);
});

test("evaluatePrecache は CSS 欠落と混入で不合格", () => {
  const fail = evaluatePrecache({
    precachedCount: 2,
    maxCount: 30,
    refChunks: ["static/chunks/app/page-1.js"],
    precachedSet: new Set([
      "static/chunks/app/page-1.js",
      "static/chunks/app/stats-9.js",
    ]),
    cssFiles: ["static/css/x.css"],
    mediaRefs: new Set(),
    missingCssFiles: ["static/css/x.css"],
  });
  assert.equal(fail.ok, false);
  assert.ok(fail.foreignAppChunks.includes("static/chunks/app/stats-9.js"));
  assert.deepEqual(fail.missingCssFiles, ["static/css/x.css"]);
});

test("生成物の重複を除いて容量と件数を求め、上限超過とCSS欠落を検出する", (t) => {
  const root = mkdtempSync(join(tmpdir(), "precache-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of [
    "public",
    ".next/server/app",
    ".next/static/css",
    ".next/static/media",
  ])
    mkdirSync(join(root, dir), { recursive: true });
  const manifest = join(
    root,
    ".next/server/app/page_client-reference-manifest.js",
  );
  const css = "static/css/x.css";
  const font = "static/media/font.woff2";
  const style = `url(/_next/${font}) url(/_next/${font})`;
  writeFileSync(manifest, JSON.stringify([css, css]));
  writeFileSync(join(root, ".next", css), style);
  writeFileSync(join(root, ".next", font), "abc");
  const files = [
    css,
    font,
    font,
    ...Array.from({ length: 28 }, (_, i) => `static/chunks/${i}.js`),
  ];
  const writeSw = () =>
    writeFileSync(
      join(root, "public/sw.js"),
      JSON.stringify(files.map((name) => `_next/${name}`)),
    );
  writeSw();
  const result = inspectPrecache(root);
  assert.equal(result.ok, true);
  assert.equal(result.precachedCount, 30);
  assert.equal(result.totalBytes, Buffer.byteLength(style) + 3);
  assert.equal(result.cssCount, 1);
  assert.equal(result.mediaCount, 1);
  files.push("static/chunks/extra.js");
  writeSw();
  assert.equal(inspectPrecache(root).ok, false);
  files.pop();
  writeSw();
  writeFileSync(manifest, JSON.stringify([css, "static/css/missing.css"]));
  const missing = inspectPrecache(root);
  assert.equal(missing.ok, false);
  assert.deepEqual(missing.missingCssFiles, ["static/css/missing.css"]);
  assert.deepEqual(missing.missingCssInPrecache, ["static/css/missing.css"]);
});
