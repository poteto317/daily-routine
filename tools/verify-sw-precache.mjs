#!/usr/bin/env node
// 事前キャッシュ（public/sw.js）がホームのシェルだけを含むかを確かめる（カード #61）。
// 使い方: npm run build の後に `node tools/verify-sw-precache.mjs`
// 前提: public/sw.js と .next/server/app/page_client-reference-manifest.js がある
// 出力: 件数・合計サイズ・欠けた参照チャンク。合格なら 0、不合格なら 1 で終わる。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Task 1: 初期エントリ約 13 + CSS メディア約 11 ≈ 24。余裕を見て 30。
const MAX_PRECACHE_COUNT = 30;

const readUniqueMatches = (text, pattern) => [
  ...new Set(text.match(pattern) ?? []),
];

export const parsePrecached = (swText) => {
  const paths = readUniqueMatches(swText, /_next\/static\/[^"'\s]+/g);
  const relative = new Set(paths.map((p) => p.replace(/^_next\//, "")));
  return { paths, relative };
};

export const parseHomeRefManifest = (refManifest) => ({
  chunks: readUniqueMatches(refManifest, /static\/chunks\/[^"\\\s]+?\.js/g),
  cssFiles: readUniqueMatches(refManifest, /static\/css\/[^"\\\s]+?\.css/g),
});

export const extractCssMediaRefs = (cssText) => {
  const mediaRefs = new Set();
  for (const m of cssText.matchAll(
    /url\(["']?\/_next\/(static\/media\/[^"')\s]+)/g,
  )) {
    mediaRefs.add(m[1]);
  }
  return mediaRefs;
};

/**
 * ホーム以外の app ルートチャンク（layout/page 以外）が混入していないか。
 * 許可プレフィックスは src/lib/swPrecacheFilter.ts の HOME_ENTRY_NAMES（app/layout・app/page）に対応。
 * 検知範囲は `static/chunks/app/` のみ。framework 等の余分は件数上限で抑える。
 */
export const findForeignAppChunks = (precachedRelative) =>
  [...precachedRelative].filter((name) => {
    const m = name.match(/^static\/chunks\/app\/(.+)$/);
    if (!m) return false;
    const base = m[1];
    return (
      base !== "layout" &&
      !base.startsWith("layout-") &&
      base !== "page" &&
      !base.startsWith("page-")
    );
  });

export const evaluatePrecache = ({
  precachedCount,
  maxCount,
  refChunks,
  precachedSet,
  cssFiles,
  mediaRefs,
  missingCssFiles = [],
}) => {
  const missing = refChunks.filter((c) => !precachedSet.has(c));
  const missingCssInPrecache = cssFiles.filter((c) => !precachedSet.has(c));
  const missingMedia = [...mediaRefs].filter((m) => !precachedSet.has(m));
  const foreignAppChunks = findForeignAppChunks(precachedSet);
  const ok =
    precachedCount <= maxCount &&
    missing.length === 0 &&
    cssFiles.length > 0 &&
    missingCssFiles.length === 0 &&
    missingCssInPrecache.length === 0 &&
    missingMedia.length === 0 &&
    foreignAppChunks.length === 0;
  return {
    missing,
    missingCssInPrecache,
    missingMedia,
    missingCssFiles,
    foreignAppChunks,
    ok,
  };
};

const sumExistingBytes = (root, relativeNames) => {
  let totalBytes = 0;
  for (const name of relativeNames) {
    const file = path.join(root, ".next", name);
    if (fs.existsSync(file)) totalBytes += fs.statSync(file).size;
  }
  return totalBytes;
};

export const inspectPrecache = (root) => {
  const { paths: precached, relative: precachedSet } = parsePrecached(
    fs.readFileSync(path.join(root, "public/sw.js"), "utf8"),
  );
  const { chunks: refChunks, cssFiles } = parseHomeRefManifest(
    fs.readFileSync(
      path.join(root, ".next/server/app/page_client-reference-manifest.js"),
      "utf8",
    ),
  );
  const mediaRefs = new Set();
  const missingCssFiles = [];
  for (const css of cssFiles) {
    const cssPath = path.join(root, ".next", css);
    if (!fs.existsSync(cssPath)) {
      missingCssFiles.push(css);
      continue;
    }
    for (const m of extractCssMediaRefs(fs.readFileSync(cssPath, "utf8"))) {
      mediaRefs.add(m);
    }
  }
  const result = evaluatePrecache({
    precachedCount: precached.length,
    maxCount: MAX_PRECACHE_COUNT,
    refChunks,
    precachedSet,
    cssFiles,
    mediaRefs,
    missingCssFiles,
  });
  return {
    ...result,
    precachedCount: precached.length,
    refChunkCount: refChunks.length,
    cssCount: cssFiles.length,
    mediaCount: mediaRefs.size,
    totalBytes: sumExistingBytes(root, precachedSet),
  };
};

export const main = () => {
  const {
    precachedCount,
    refChunkCount,
    cssCount,
    mediaCount,
    totalBytes,
    missing,
    missingCssInPrecache,
    missingMedia,
    missingCssFiles,
    foreignAppChunks,
    ok,
  } = inspectPrecache(process.cwd());

  console.log(
    `事前キャッシュ件数: ${precachedCount}（合格基準 ${MAX_PRECACHE_COUNT} 件以下）`,
  );
  console.log(`合計サイズ: ${(totalBytes / 1_000_000).toFixed(2)} MB（10 進）`);
  console.log(
    `ホームの参照チャンク: ${refChunkCount} 件、欠けたもの: ${missing.length} 件`,
  );
  for (const m of missing) console.log(`  欠け: ${m}`);
  console.log(
    `ホームの CSS: ${cssCount} 件、ディスク欠落: ${missingCssFiles.length} 件、precache 欠落: ${missingCssInPrecache.length} 件`,
  );
  for (const m of missingCssFiles) console.log(`  欠け（CSS ファイル）: ${m}`);
  for (const m of missingCssInPrecache)
    console.log(`  欠け（CSS precache）: ${m}`);
  console.log(
    `ホームの CSS が参照するメディア: ${mediaCount} 件、欠けたもの: ${missingMedia.length} 件`,
  );
  for (const m of missingMedia) console.log(`  欠け（メディア）: ${m}`);
  console.log(`ホーム以外の app チャンク混入: ${foreignAppChunks.length} 件`);
  for (const m of foreignAppChunks) console.log(`  混入: ${m}`);
  console.log(ok ? "合格" : "不合格");
  process.exit(ok ? 0 : 1);
};

const isDirectRun =
  process.argv[1] &&
  path.resolve(fileURLToPath(import.meta.url)) ===
    path.resolve(process.argv[1]);
if (isDirectRun) {
  main();
}
