# デプロイされた最新版を、再インストールせずに使えるようにする 実装プラン（#133）

設計: `docs/superpowers/specs/2026-12-24-app-update-notice-design.md`

各タスクは、失敗するテストを先に書いて進める。コミットは最後にまとめて行う。

## タスク 1: 版の識別

- `next.config.ts`: `generateBuildId: () => randomUUID()`（`node:crypto`）。`webpack(config, { isServer, dev, buildId, webpack })` で、`isServer` のときだけ `new webpack.DefinePlugin({ "process.env.APP_BUILD_ID": JSON.stringify(buildId) })` を足す
- `src/lib/appBuildId.ts`（新規）: `getAppBuildId(): string` = `process.env.APP_BUILD_ID ?? ""`。サーバー側だけで使う
- `src/app/api/version/route.ts`（新規）: `export const dynamic = "force-static"`、`GET()` は `Response.json({ version: getAppBuildId() })`
- `src/proxy.ts`: matcher の除外に `api/version` を足す（静的に解析されるのでリテラルのまま）。`src/__tests__/proxyCsp.test.ts` に、`/api/version` が対象外で `/` が対象のままであることを足す
- `src/app/layout.tsx` から `AppClientProviders` に、必須の props `appVersion: string` を渡す（省略可能にすると配線漏れに気づけない。L-060）
- `tools/verify-csp-nonce.mjs`: 本番サーバーを起動して `/` を調べているので、そこに「`/api/version` の `version` が空でなく、`/` の HTML に同じ値が入っている」の検査を足す。判定は純粋な関数に分け、`tools/__tests__/verify-csp-nonce.test.mjs` で確かめる。埋め込みやレイアウトの配線が壊れると、機能全体が何も言わずに止まるため
- テスト: `src/lib/__tests__/nextConfigBuildId.test.ts`（ID が呼ぶたびに違う。サーバーでは埋め込み、ブラウザ側では埋め込まない）、`src/app/api/version/__tests__/route.test.ts`（node 環境）、既存の `AppClientProviders.test.tsx` に props の受け渡し

## タスク 2: 確認と更新の処理（`src/features/app-update/`）

- `versionApi.ts`・`documentCache.ts`・`pageReload.ts`（SRP の見直しで、当初の `appUpdateService.ts` を分けた。確認の時点は `versionCheckSchedule.ts`）
  - `fetchLatestVersion(): Promise<string | null>`: `withTimeout`（10 秒）の中で `fetch("/api/version", { cache: "no-store", signal })`。`ok` でない・JSON でない・`version` が空でない文字列でない・例外は、すべて `null`
  - `refreshDocumentCache(): Promise<boolean>`: `withTimeout`（10 秒）の中で `fetch("/", { cache: "no-store", signal })` し、本文まで読む。`ok` でない・例外は `false`。`caches` があれば `DOCUMENT_CACHE_NAME`（`warmDocumentCache.js` の定数）へ `put("/", …)`。保存の失敗は無視して `true`
  - `hasUserInteracted(): boolean`: `navigator.userActivation?.hasBeenActive ?? true`
  - `claimAutoReload(version): boolean`: `sessionStorage` のキー `app-update-auto-reloaded:<版>` が無ければ書いて `true`（版ごとのキーなので、試した版はすべて残る）。記録があるか、例外なら `false`
  - `reloadPage()`: `window.location.reload()`
- `useAppUpdate.ts`: `useAppUpdate(currentVersion)` は `{ status, update, dismiss }` を返す。`status` は `"idle" | "available" | "updating" | "failed"`
  - `currentVersion` が空なら確認しない
  - 確認の時点は、マウント時・`visibilitychange` で表示になったとき・表示中の 1 時間ごと。確認中・更新中は始めない
  - 最新の版が違えば、操作前で `claimAutoReload` が `true` のときは自動の更新、それ以外は `available`。自動の更新は、`refreshDocumentCache` が `false`、または終わった時点で操作済みなら `available`
  - `update()` は `updating` にして `refreshDocumentCache`。成功なら `reloadPage`、失敗なら `failed`。二度押しは ref で防ぐ。更新を始めた後に終わった確認の結果は捨てる
  - `dismiss()` は `idle` に戻すだけで、版を記録しない。次の確認で違う版なら、また `available` にする
  - アンマウントでリスナーとタイマーを外し、その後に終わった処理は状態の変更も再読み込みもしない
- テスト: 上の分岐をすべて。Strict Mode の二重マウントでも確認が動き続けること。`dismiss` の後、表示し直すと同じ版でもまた `available` になること

## タスク 3: 表示

- `AppUpdateBanner.tsx`（表示だけ。`status`・`onUpdate`・`onDismiss`）、`AppUpdateNotifier.tsx`（`useAppUpdate` を使う）、`locales/ja.json`、`AppUpdateBanner.stories.tsx`、`index.ts`
- `role="status"` で画面の下に固定する。`updating` の間はバナーの代わりに `AppUpdateProgressDialog.tsx`（`<dialog>` を `showModal()` で開き、「更新中…」を出す）を表示する。表示中は `window` の capture で `keydown` を受け、すべてのキーで `stopImmediatePropagation()`、Escape では `preventDefault()` も呼ぶ。`cancel` も止める。React の `onKeyDown` では、`document` に直接登録された `useCloseOnEscape` などを止められず、背後のフォームが閉じて入力が消える。jsdom には `showModal` が無いので、テストで差し替える
- `AppClientProviders` で `ClientProviders` より前に `<AppUpdateNotifier currentVersion={appVersion} />` を置く。`src/components` は features に依存しないので、組み立ては `src/app` で行う。後の要素が手前になるので、保存失敗のバナーが上に出る
- テスト: 文言、ボタン、`updating` のモーダル（`showModal` の呼び出し、`document` に登録したリスナーに `dialog` と `body` のどちらのキーも届かない、外した後は届く）、`AppUpdateNotifier` のつなぎ（「更新」で `update` だけ、「あとで」で `dismiss` だけが呼ばれる。`currentVersion` が hook に渡る。`idle` では何も出ない）、`AppClientProviders` での配置の順番

## タスク 4: ブラウザでの確認・文書・検証

- ブラウザでの確認（`.claude/dev-flow/check-update.mjs`、git 管理外）: 内容の違う 2 つの本番ビルドを別のディレクトリに用意し、1 つのポートの中継サーバーで切り替える。設計の条件 1〜6 と、「あとで」で消えて表示し直すとまた出ることを、Service Worker を有効にした Chromium で確かめる。ルーティンのフォームに入力 → 「更新」 → 待つ間に Escape → 失敗で、フォームと入力が残ることも確かめる。条件 7 は、同じ内容を 2 回ビルドしてファイル名を比べる
- 文書: `docs/04-reference/features.md` の PWA の節、`docs/03-testing/test-matrix.md` の 26 節、`docs/02-development/architecture.md` の Hooks・features の説明のうち該当する所、`README.md` のデプロイの節
- `npm run verify` と、変更したファイルの prettier
