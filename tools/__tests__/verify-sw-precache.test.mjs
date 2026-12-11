import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluatePrecache,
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
