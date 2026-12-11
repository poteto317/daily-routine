# Service Worker 事前キャッシュをホームの起動に必要なものだけに絞る 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Service Worker の事前キャッシュ（`InjectManifest`）を、ホームの初期表示に必要なファイルだけに絞り、`public/sw.js` の `_next/static` 件数を 30 件以下にする（カード #61）。

**Architecture:** webpack のコンパイル内で、ホームのエントリ（`main-app`・`app/layout`・`app/page`）の初期チャンク（`files` + `auxiliaryFiles`、非同期の子は含めない）のファイル集合を求め、`InjectManifest` の `include` 関数でそれに属するアセットだけを通す。判定ロジックは純粋関数として `src/lib/swPrecacheFilter.ts` に切り出し、単体テストする。ビルド後の件数・サイズ・参照チャンクの充足は `tools/verify-sw-precache.mjs` で確かめる。

**Tech Stack:** Next.js（`next build --webpack`）、workbox-webpack-plugin 7.4.1（`InjectManifest`）、TypeScript、Jest（`npm test`）、Node.js（検証スクリプト）

## Global Constraints

- 事前キャッシュの `_next/static` 件数の合格基準は **30 件以下**（`tools/verify-sw-precache.mjs` の閾値 `MAX_PRECACHE_COUNT = 30`。Task 1 で初期＋メディア約 24）。
- ホームの参照チャンク（`.next/server/app/page_client-reference-manifest.js` に現れる `static/chunks/...`）は、事前キャッシュに **必ず含まれる**。欠けた場合の扱いは Task 3 に書く。
- `custom-sw.js` の登録・通知・キャッシュ設定（`dynamic-cache` の上限 50 件・30 日、`document-cache` の上限 10 件・7 日）は変えない。
- SW のビルド時に `.next/` の出力ファイルを読まない（ファイルの生成順序に依存するため）。判定は webpack のコンパイル情報だけで行う。
- コミットはこのプランでは行わない（`/feature` の手順 11 に従い、コミットは後段の `/commit-ja` で行う）。
- テストは `npm test -- <パス>` で実行する（`TZ=Asia/Tokyo` を付けるため、`npx jest` を直接使わない）。
- 作業ブランチ: `feat/sw-precache-entry-only`（main から切る）。

---

## File Structure

- Create: `src/lib/swPrecacheFilter.ts` — ホームのエントリ初期チャンクのファイル集合を求め、アセット名が含まれるかを判定する（純粋関数）。
- Create: `src/lib/__tests__/swPrecacheFilter.test.ts` — 上の単体テスト。
- Modify: `next.config.ts`（`InjectManifest` の設定）— `include` を追加する。
- Create: `tools/verify-sw-precache.mjs` — `public/sw.js` と `.next` の出力から件数・サイズ・参照チャンクの充足を確かめる検証スクリプト。
- Modify: `package.json` — `verify:sw-precache` スクリプトを追加。

---

### Task 1: 変更前の計測（ベースライン）と、エントリ名・到達性の確認

**Files:**

- なし（計測のみ。結果は末尾の「Task 1 の結果メモ」に書き、Task 2・3 の判断材料にする）

**Interfaces:**

- Consumes: なし
- Produces: エントリ名の実在確認（Task 2 の `HOME_ENTRY_NAMES`）、変更前の件数と合計サイズ（Task 6 の比較）、参照チャンクがエントリの初期ファイルに入っているかの判定（Task 3 の方式の選択）

- [ ] **Step 1: 変更前のビルドを行う**

Run: `npm run build`
Expected: 成功（`public/sw.js` が再生成される）

- [ ] **Step 2: 変更前の件数と合計サイズを数える**

Run:

```bash
cd /Users/mash/Desktop/daily-routine && grep -o '_next/static/[^"'"'"' ]*' public/sw.js | sort -u > /private/tmp/claude-501/s/126849780968/scratchpad/precache-before.txt && wc -l < /private/tmp/claude-501/s/126849780968/scratchpad/precache-before.txt && sed 's#^_next/#.next/#' /private/tmp/claude-501/s/126849780968/scratchpad/precache-before.txt | xargs stat -f%z | awk '{s+=$1} END {printf "合計 %.2f MB（10 進）\n", s/1000000}'
```

Expected: 件数（見積もり 61）と合計サイズが出る。両方を結果メモに書く。

- [ ] **Step 3: webpack のエントリ名と、参照チャンクの到達性を確かめる**

`next.config.ts` の `webpack` 関数の中で、`config.plugins.push(...)` の直前に次の一時プラグインを足す（確認後に必ず消す。コミットしない）。`compilation` は `afterCompile` のフックで受け取る:

```ts
// 一時確認用（Task 1 の後に削除する）
config.plugins.push({
  apply(compiler: {
    hooks: {
      afterCompile: {
        tap: (
          name: string,
          fn: (c: {
            entrypoints: Map<string, { getFiles(): string[] }>;
          }) => void,
        ) => void;
      };
    };
  }) {
    compiler.hooks.afterCompile.tap("entry-probe", (compilation) => {
      for (const [name, entry] of compilation.entrypoints) {
        console.log("[entry]", name, JSON.stringify(entry.getFiles()));
      }
    });
  },
});
```

Run: `npm run build` の出力から `[entry]` の行を控える。
Expected: `main-app`・`app/layout`・`app/page` などの名前と、各エントリの初期ファイル一覧が出る。

続けて、ビルド後に次で参照チャンクが初期ファイルに入っているかを確かめる（`<エントリの初期ファイル>` は上の `[entry]` の出力を貼る）:

```bash
cd /Users/mash/Desktop/daily-routine && grep -o 'static/chunks/[^"\\ ]*\.js' .next/server/app/page_client-reference-manifest.js | sort -u > /private/tmp/claude-501/s/126849780968/scratchpad/ref-chunks.txt && cat /private/tmp/claude-501/s/126849780968/scratchpad/ref-chunks.txt
```

Expected: ホームの参照チャンク一覧。これを `[entry]` の初期ファイルと照らし、**全部入っていれば「初期ファイルで足りる」**、入っていないものがあれば **「到達可能な子のチャンクグループまで必要」** と結果メモに書く。

- [ ] **Step 4: 一時ログを消す**

Run: `git -C /Users/mash/Desktop/daily-routine diff --stat next.config.ts`
Expected: 差分なし（一時ログが残っていれば削除して再確認する）。

- [ ] **Step 5: 結果メモを書く**

末尾の「Task 1 の結果メモ」に、次を記入する: 変更前の件数、合計サイズ、エントリ名の一覧、参照チャンクが初期ファイルに入っているかの判定（足りる / 到達可能な子まで必要）。

---

### Task 2: 到達可能なチャンクのファイル集合と判定関数（純粋関数）

**Files:**

- Create: `src/lib/swPrecacheFilter.ts`
- Test: `src/lib/__tests__/swPrecacheFilter.test.ts`

**Interfaces:**

- Consumes: なし
- Produces:
  - `HOME_ENTRY_NAMES: readonly string[]`（値は Task 1 で確認したエントリ名。既定は `["main-app", "app/layout", "app/page"]`）
  - `type ChunkLike = { files: Iterable<string>; auxiliaryFiles: Iterable<string> }`
  - `type ChunkGroupLike = { chunks: ChunkLike[] }`（初期チャンクのみ。`getChildren` は使わない）
  - `collectEntryInitialFiles(entrypoints: ReadonlyMap<string, ChunkGroupLike>, names: readonly string[]): Set<string>` — 指定した名前のエントリの初期チャンクの `files` と `auxiliaryFiles` だけを集める。非同期の子は含めない。要求名が1つでも欠けると throw する。
  - `isHomeShellAsset(assetName: string, shellFiles: ReadonlySet<string>): boolean` — アセット名（webpack の `asset.name`、`static/...` 形式）が集合に含まれるかを返す。
  - **実装の正本:** Task 1 の結果どおり初期のみ。下のコードブロックに古い `collectReachableFiles` 例が残っていても、実装・設計書・Task1 メモを正とする。

- [ ] **Step 1: 失敗するテストを書く**

`src/lib/__tests__/swPrecacheFilter.test.ts`:

```ts
import {
  collectReachableFiles,
  isHomeShellAsset,
  type ChunkGroupLike,
} from "../swPrecacheFilter";

const group = (
  files: string[],
  children: ChunkGroupLike[] = [],
  auxiliaryFiles: string[] = [],
): ChunkGroupLike => ({
  chunks: [{ files, auxiliaryFiles }],
  getChildren: () => children,
});

describe("collectReachableFiles", () => {
  it("指定したエントリと、その非同期の子のファイル（補助ファイルを含む）を集める", () => {
    const lazyStats = group(["static/chunks/app/stats-3.js"]);
    const page = group(
      ["static/chunks/app/page-2.js"],
      [lazyStats],
      ["static/media/font-7.woff2"],
    );
    const entrypoints = new Map([
      ["app/page", page],
      ["app/settings", group(["static/chunks/app/settings-9.js"])],
    ]);

    const files = collectReachableFiles(entrypoints, ["app/page"]);

    expect([...files].sort()).toEqual([
      "static/chunks/app/page-2.js",
      "static/chunks/app/stats-3.js",
      "static/media/font-7.woff2",
    ]);
  });

  it("循環しても止まり、重複なく集める", () => {
    const a = group(["static/chunks/a.js"]);
    const b = group(["static/chunks/b.js"], [a]);
    a.getChildren = () => [b];
    const entrypoints = new Map([["main-app", a]]);

    expect(
      [...collectReachableFiles(entrypoints, ["main-app"])].sort(),
    ).toEqual(["static/chunks/a.js", "static/chunks/b.js"]);
  });

  it("存在しない名前は無視する", () => {
    const entrypoints = new Map([["main-app", group(["static/chunks/m.js"])]]);

    expect([
      ...collectReachableFiles(entrypoints, ["main-app", "missing"]),
    ]).toEqual(["static/chunks/m.js"]);
  });
});

describe("isHomeShellAsset", () => {
  const shell = new Set(["static/chunks/main-app-1.js"]);

  it("シェルに含まれるアセット名は真", () => {
    expect(isHomeShellAsset("static/chunks/main-app-1.js", shell)).toBe(true);
  });

  it("シェルに含まれないアセット名は偽", () => {
    expect(isHomeShellAsset("static/chunks/app/stats-9.js", shell)).toBe(false);
  });
});
```

- [ ] **Step 2: テストが失敗することを確かめる**

Run: `npm test -- src/lib/__tests__/swPrecacheFilter.test.ts`
Expected: FAIL（`Cannot find module '../swPrecacheFilter'`）

- [ ] **Step 3: 最小の実装を書く**

`src/lib/swPrecacheFilter.ts`:

```ts
/**
 * 事前キャッシュに入れるホームのエントリ名（webpack の entrypoints のキー）。
 * Task 1 で実ビルドから確認した値を使う。
 */
export const HOME_ENTRY_NAMES: readonly string[] = [
  "main-app",
  "app/layout",
  "app/page",
];

export type ChunkLike = {
  files: Iterable<string>;
  auxiliaryFiles: Iterable<string>;
};

export type ChunkGroupLike = {
  chunks: ChunkLike[];
  getChildren(): ChunkGroupLike[];
};

/**
 * 指定したエントリから到達できるチャンクグループ（非同期の子を含む）のファイルを集める。
 * チャンクの files と auxiliaryFiles の両方を集める（CSS から参照するメディアは auxiliaryFiles に入りうる）。
 * 存在しない名前は無視し、循環があっても一度だけ訪れる。
 */
export const collectReachableFiles = (
  entrypoints: ReadonlyMap<string, ChunkGroupLike>,
  names: readonly string[],
): Set<string> => {
  const files = new Set<string>();
  const visited = new Set<ChunkGroupLike>();
  const stack: ChunkGroupLike[] = [];
  for (const name of names) {
    const entry = entrypoints.get(name);
    if (entry) stack.push(entry);
  }
  while (stack.length > 0) {
    const group = stack.pop()!;
    if (visited.has(group)) continue;
    visited.add(group);
    for (const chunk of group.chunks) {
      for (const file of chunk.files) files.add(file);
      for (const file of chunk.auxiliaryFiles) files.add(file);
    }
    stack.push(...group.getChildren());
  }
  return files;
};

/** アセット名（webpack の asset.name、`static/...` 形式）がホームのシェルに含まれるか。 */
export const isHomeShellAsset = (
  assetName: string,
  shellFiles: ReadonlySet<string>,
): boolean => shellFiles.has(assetName);
```

- [ ] **Step 4: テストが通ることを確かめる**

Run: `npm test -- src/lib/__tests__/swPrecacheFilter.test.ts`
Expected: PASS（5 件）

---

### Task 3: `next.config.ts` の InjectManifest に include を設定する

**Files:**

- Modify: `next.config.ts`（`InjectManifest` の設定）

**Interfaces:**

- Consumes: `HOME_ENTRY_NAMES`, `collectEntryInitialFiles`, `isHomeShellAsset`（Task 2）
- Produces: `public/sw.js` の事前キャッシュが、ホームのシェルのファイルだけになる（Task 4 で検証する）

- [ ] **Step 1: workbox の include 関数の引数を確かめる**

Run: `sed -n 26,31p node_modules/workbox-webpack-plugin/build/lib/get-manifest-entries-from-compilation.js`
Expected: `condition({ asset, compilation })` の形。`asset.name` が `static/...` 形式であることを確かめる。

- [ ] **Step 2: include を追加する**

`next.config.ts` の先頭の import に次を足す:

```ts
import {
  HOME_ENTRY_NAMES,
  collectEntryInitialFiles,
  isHomeShellAsset,
} from "./src/lib/swPrecacheFilter";
```

`nextConfig` の定義より前に、コンパイルごとのシェル集合を覚える `WeakMap` を置く:

```ts
const shellFilesByCompilation = new WeakMap<object, Set<string>>();
```

`InjectManifest` の設定（`exclude: [...]` の直後、`compileSrc: true,` の前）に次を足す:

```ts
// ホームのエントリ初期ファイルだけを事前キャッシュに入れる（カード #61）
include: [
  ({ asset, compilation }) => {
    let shell = shellFilesByCompilation.get(compilation);
    if (!shell) {
      shell = collectEntryInitialFiles(
        compilation.entrypoints,
        HOME_ENTRY_NAMES,
      );
      shellFilesByCompilation.set(compilation, shell);
    }
    return isHomeShellAsset(asset.name, shell);
  },
],
```

- [ ] **Step 3: 型チェックを通す**

Run: `npm run typecheck`
Expected: エラーなし

- [ ] **Step 4: ビルドして件数を見る**

Run: `npm run build && grep -o '_next/static/[^"'"'"' ]*' public/sw.js | sort -u | wc -l`
Expected: 件数が 30 以下。

- [ ] **Step 5: 参照チャンクが欠けていないかを確かめる**

Run: `grep -o 'static/chunks/[^"\\ ]*\.js' .next/server/app/page_client-reference-manifest.js | sort -u | while read f; do grep -q "_next/$f" public/sw.js || echo "欠け: $f"; done; echo done`
Expected: `欠け:` が 1 行も出ない（`done` だけ出る）。

**欠けた場合の扱い:** ファイル名はビルドごとにハッシュが変わるため、固定のファイル名リストで補う方法は使わない。その場合は Task 3 で作業を止め、欠けたチャンクと Task 1 の結果メモを添えてユーザーに報告する（方式の見直しが要る）。

---

### Task 4: 検証スクリプトを作り、件数・サイズ・参照チャンクの充足を確かめる

**Files:**

- Create: `tools/verify-sw-precache.mjs`
- Modify: `package.json`（`scripts` に `verify:sw-precache` を追加）

**Interfaces:**

- Consumes: `public/sw.js`、`.next/server/app/page_client-reference-manifest.js`、`.next/static/` のファイル（ビルド後に存在する前提）
- Produces: 終了コード 0（合格）または 1（不合格）。件数・合計サイズ・欠けた参照チャンク・欠けたメディアを標準出力に出す。

- [ ] **Step 1: スクリプトが無いことを確かめる**

Run: `node tools/verify-sw-precache.mjs; echo "exit=$?"`
Expected: `Cannot find module` で失敗する（まだ作っていないため）。

- [ ] **Step 2: スクリプトを書く**

`tools/verify-sw-precache.mjs`:

```js
#!/usr/bin/env node
// 事前キャッシュ（public/sw.js）がホームのシェルだけを含むかを確かめる（カード #61）。
// 使い方: npm run build の後に `node tools/verify-sw-precache.mjs`
// 前提: public/sw.js と .next/server/app/page_client-reference-manifest.js がある
// 出力: 件数・合計サイズ・欠けた参照チャンク。合格なら 0、不合格なら 1 で終わる。
import fs from "node:fs";
import path from "node:path";

const MAX_PRECACHE_COUNT = 30;
const root = process.cwd();

const swText = fs.readFileSync(path.join(root, "public/sw.js"), "utf8");
const precached = [...new Set(swText.match(/_next\/static\/[^"'\s]+/g) ?? [])];
const precachedSet = new Set(precached.map((p) => p.replace(/^_next\//, "")));

const refManifest = fs.readFileSync(
  path.join(root, ".next/server/app/page_client-reference-manifest.js"),
  "utf8",
);
const refChunks = [
  ...new Set(refManifest.match(/static\/chunks\/[^"\\\s]+?\.js/g) ?? []),
];
const missing = refChunks.filter((c) => !precachedSet.has(c));

// ホームの CSS が参照するメディア（フォント・画像）も事前キャッシュに入っているか
const cssFiles = [
  ...new Set(refManifest.match(/static\/css\/[^"\\\s]+?\.css/g) ?? []),
];
const mediaRefs = new Set();
for (const css of cssFiles) {
  const cssPath = path.join(root, ".next", css);
  if (!fs.existsSync(cssPath)) continue;
  for (const m of fs
    .readFileSync(cssPath, "utf8")
    .matchAll(/url\(["']?\/_next\/(static\/media\/[^"')\s]+)/g)) {
    mediaRefs.add(m[1]);
  }
}
const missingMedia = [...mediaRefs].filter((m) => !precachedSet.has(m));

let totalBytes = 0;
for (const name of precachedSet) {
  const file = path.join(root, ".next", name);
  if (fs.existsSync(file)) totalBytes += fs.statSync(file).size;
}

console.log(
  `事前キャッシュ件数: ${precached.length}（合格基準 ${MAX_PRECACHE_COUNT} 件以下）`,
);
console.log(`合計サイズ: ${(totalBytes / 1_000_000).toFixed(2)} MB（10 進）`);
console.log(
  `ホームの参照チャンク: ${refChunks.length} 件、欠けたもの: ${missing.length} 件`,
);
for (const m of missing) console.log(`  欠け: ${m}`);
console.log(
  `ホームの CSS が参照するメディア: ${mediaRefs.size} 件、欠けたもの: ${missingMedia.length} 件`,
);
for (const m of missingMedia) console.log(`  欠け（メディア）: ${m}`);

// CSS が 1 つも見つからない場合は、メディアを確かめられないため不合格にする
const ok =
  precached.length <= MAX_PRECACHE_COUNT &&
  missing.length === 0 &&
  cssFiles.length > 0 &&
  missingMedia.length === 0;
console.log(ok ? "合格" : "不合格");
process.exit(ok ? 0 : 1);
```

- [ ] **Step 3: package.json にスクリプトを足す**

`package.json` の `scripts` に次の 1 行を足す（前後の行のカンマに注意）:

```json
"verify:sw-precache": "node tools/verify-sw-precache.mjs",
```

- [ ] **Step 4: 検証を実行する**

Run: `npm run build && npm run verify:sw-precache`
Expected: 件数が 30 以下、欠けた参照チャンクが 0 件、`合格` と出て終了コード 0。

- [ ] **Step 5: 不合格の経路を確かめる**

閾値を一時的に 1 にして実行し、`不合格` と終了コード 1 が出ることを確かめ、元の 20 に戻す。

Run: `sed -i '' 's/MAX_PRECACHE_COUNT = 30/MAX_PRECACHE_COUNT = 1/' tools/verify-sw-precache.mjs && npm run verify:sw-precache; echo "exit=$?"; sed -i '' 's/MAX_PRECACHE_COUNT = 1;/MAX_PRECACHE_COUNT = 30;/' tools/verify-sw-precache.mjs; grep -n "MAX_PRECACHE_COUNT = " tools/verify-sw-precache.mjs`
Expected: `不合格` と `exit=1`。最後の grep で `MAX_PRECACHE_COUNT = 30;` に戻ったことを確かめる。

---

### Task 5: ホームの表示・通知・キャッシュの枠を確かめる

**Files:**

- なし（確認のみ）

**Interfaces:**

- Consumes: Task 3 のビルド結果
- Produces: 完了報告に書く確認結果（ホームの表示、通知の表示、キャッシュの枠の判定）

- [ ] **Step 1: 全体のテストを通す**

Run: `npm test`
Expected: 全件 PASS。既存テストの失敗があれば、原因を確かめ、この変更と無関係なら完了報告に書く。

- [ ] **Step 2: 本番ビルドをローカルで起動する**

Run: `npm start`（別プロセスで動かす。確認後に停止する）
Expected: 起動ログに表示された URL（既定 `http://localhost:3000`）で応答する。

- [ ] **Step 3: ホームの表示を確かめる**

ブラウザでホームを開く。Service Worker が有効になってから、再読み込みしてもホームが表示され、コンソールに JS のエラーが無いことを確かめる。
Expected: ホームが表示され、エラーが無い。

- [ ] **Step 4: 通知の表示を確かめる**

既存の通知は次の手順で 1 回表示させる。

1. ブラウザで通知の許可を与える（ローカルの開発用ブラウザで、自分の操作として行う）。
2. 開発者ツールのコンソールで、Service Worker へ「今の JST の時刻」のスケジュールを送る。時刻は `HH:MM`（JST）で、今の時刻に合わせる。`dayOfWeek` などの曜日の条件は `src/service-worker/custom-sw/checkAndSendNotifications.js` の `shouldSkipSchedule` を読んで、今日が対象になる値にする。

```js
navigator.serviceWorker.controller.postMessage({
  type: "SCHEDULE_NOTIFICATIONS",
  schedules: [
    {
      id: "verify-1",
      title: "検証通知",
      time: "HH:MM",
      minutesAfter: 0 /* 曜日などの条件 */,
    },
  ],
});
```

3. 次の判定周期（`checkAndSendNotifications` の実行）で、コンソールに `[Custom SW] Sending notification: 検証通知` が出て、通知が 1 回表示されることを確かめる。

Expected: 通知が 1 回表示され、ログに `Sending notification` が出る。通知の許可が無い、または `shouldSkipSchedule` の条件で対象外になる場合は、その理由を完了報告に書き、条件を直して再試行する。

- [ ] **Step 5: キャッシュの枠を判定する**

ホームと主要ページ（統計など遅延読み込みのページ）を一度ずつ開き、開発者ツールの Application で次を数える。

- `dynamic-cache` の件数。判定: 50 以下なら枠に収まる。
- 訪問したページごとに、`document-cache` に HTML があり、そのページの遅延チャンクが `dynamic-cache` にあるか。判定: 全部あれば「崩れない」。欠けたページがあれば、そのページ名と欠けたチャンク数を完了報告に書く。

Expected: 件数と、ページごとの判定（全部あり、または欠けたページ名）を記録する。

---

### Task 6: 変更前後の比較を記録し、全体の検証を通す

**Files:**

- なし

**Interfaces:**

- Consumes: Task 1 のベースライン、Task 4 の検証結果、Task 5 の確認結果
- Produces: 完了報告（件数の変化、サイズの変化、確認結果、残るリスク）

- [ ] **Step 1: 全体の検証を通す**

Run: `npm run lint && npm run typecheck && npm test && npm run format:check`
Expected: 全部成功。`format:check` で失敗したら `npx prettier --write <変更したファイル>` で整え、再実行する。

- [ ] **Step 2: 比較をまとめる**

- 件数: Task 1 の値 → Task 4 の値
- 合計サイズ: Task 1 の値 → Task 4 の値（どちらも 10 進 MB）
- 残るリスク（完了報告に書く）:
  - 一度も開いていないページは、オフラインでは開けない（設計書の決めたこと 5）。
  - 旧ビルドのチャンクは `dynamic-cache` に 30 日残り、上限 50 件の枠を先に使う。枠の数は Task 5 の結果。
  - 訪問済みページの HTML が `document-cache` に残り、チャンクが押し出されると崩れうる。該当ページは Task 5 の結果。

---

## Task 1 の結果メモ

- 変更前（include 無し相当の全件）: `_next/static` **58 件**、合計約 **2.49 MB**（10 進）
- エントリ名（実在）: `main-app`（初期 4 / 子 21）、`app/layout`（初期 7 / 子 0）、`app/page`（初期 7 / 子 30）ほか
- ホーム参照チャンク 8 件は **初期ファイルに全て含まれる**（子を辿る必要なし）
- 子を再帰すると遅延ページまで入り 58 件のままになる → **初期チャンク + auxiliaryFiles のみ**を採用
- 初期ユニーク約 13 + CSS メディア 11 ≈ **24 件** → 合格基準を **30 以下**に更新
