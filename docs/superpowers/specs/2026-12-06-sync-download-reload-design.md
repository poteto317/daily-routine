# クラウドからのダウンロード後の再読み込みのテスト 設計書

かんばんカード: https://scrum-board-ajs5phscdq-an.a.run.app/items/41?project=8

## 背景

`src/features/sync/sync/download.ts` の `downloadFromFirestore` は、`reload` を省いたとき（既定は `true`）、ダウンロードに成功するとページを再読み込みする（80〜82 行目）。既定のまま呼んでいるのは、設定画面の「クラウドから復元」（`src/features/settings/state/useCloudSyncActions.ts`）と初回の同期（`src/features/sync/sync/initialSync.ts`）の 2 か所。

再読み込みが抜けると、画面のメモリ上の古い状態が残り、次の保存でダウンロードしたばかりのデータを上書きするおそれがある。ところが、既存のテスト（`src/features/sync/__tests__/sync.download.test.ts`）はすべて `{ reload: false }` で呼んでいるので、再読み込みの行は一度も実行されず、抜けても検出できない。

## 決めたこと

1. **再読み込みは、既存の `reloadAfterDownload`（`src/hooks/headerSyncReload.ts`）を呼ぶ形に変える。** 振る舞いは変えない（中身は同じ `window.location.reload()`）。
   - 理由: jsdom 26 では `window.location.reload` は読み取り専用で、`jest.spyOn(window.location, "reload")` は「Cannot assign to read only property 'reload'」で失敗する。`Object.defineProperty(window, "location", …)` も「Cannot redefine property: location」で失敗する（このリポジトリの Jest 30・jsdom 26.1.0 で確かめた）。そのため、呼び出しをモジュールの関数にし、テストでは `jest.mock` で差し替える。
   - `reloadAfterDownload` は、ヘッダーと同期の管理画面がダウンロードの後の再読み込みに既に使っていて、テストでも `jest.mock("@/hooks/headerSyncReload", …)` で差し替えている。関数名も「ダウンロードの後の再読み込み」で、この用途と一致する。
   - モジュール名（`headerSyncReload`）はヘッダー向けだが、関数名が用途を表しているので、このカードでは名前を変えない（名前の変更は範囲が広がるので別のカードにする）。
   - 依存の向き: `docs/02-development/coding-standards.md` の §2 で、features から hooks への参照は許されている。同じ `features/sync` の `src/features/sync/useSyncSnapshotActionHandlers.ts` も、この関数を既に読んでいる。`headerSyncReload.ts` は何も import しないので、`hooks/headerSyncActions.ts` が `downloadFromFirestore` を読んでいても循環は起きない。
2. **テストは `sync.download.test.ts` に足す。** 既存のテストの道具（`setupSyncTestEnvironment`、`mockExistingSyncDocument`、`mockMissingSyncDocument`）をそのまま使う。
3. **再読み込みの時点のステータスを確かめる。** 再読み込みを呼ぶ時点の `getSyncStatus()` を控え、`isSyncing` が `false`、`error` が `null` になっていることを確かめる。再読み込みの後にステータスを書く順になると、再読み込み後の画面に「同期中」が残るため。
4. **既定の値は「引数なし」で確かめる。** `downloadFromFirestore()` と、`reload` を書かない `downloadFromFirestore({})` の両方。

## 代替と選ばなかった理由

- **jsdom が出す「Not implemented: navigation」の `console.error` を見て、再読み込みを判定する。** 本番のコードを変えずに済むが、jsdom の内部の文言に依存し、版が上がると黙って壊れる。呼ばれた回数も正確に数えられない。
- **`sync/sync` の中に再読み込みの関数を新しく作る。** 依存の向きは `sync/sync` の中で閉じるが、`reloadAfterDownload` と同じ中身の関数が 2 つになる。features から hooks への参照は規約で許されているので、既存の関数を使う。
- **`downloadFromFirestore` に再読み込みの関数を引数で渡せるようにする。** 呼び出し側の 2 か所と型が変わり、テストのためだけに公開の API が広がる。

## 確かめるケース

`sync.download.test.ts` に `describe("ダウンロードの後の再読み込み")` を足す。`jest.mock("@/hooks/headerSyncReload", () => ({ reloadAfterDownload: jest.fn() }))` で差し替える。呼ばれたかは、すべて `toHaveBeenCalledTimes` で回数まで確かめる（`toHaveBeenCalled()` だと 2 回呼ぶ変異が生き残る）。

1. 引数なしで成功すると、再読み込みを 1 回呼ぶ。
2. `reload` を書かない `{}` で成功すると、再読み込みを 1 回呼ぶ。
3. 再読み込みを呼ぶ時点で、ステータスの `isSyncing` が `false`、`error` が `null` になっている。
   - 呼ぶ前に `setSyncStatus({ isSyncing: true, error: "前のエラー" })` にしておく。テストの準備（`setupSyncTestEnvironment`）は `localStorage` を消すので、ステータスは既定値（`isSyncing: false`・`error: null`）から始まり、このままでは時点の確認が偶然に通る。
   - モックの中では `mockImplementationOnce(() => { captured = getSyncStatus(); })` でステータスを控えるだけにし、呼んだ後で `expect(reloadAfterDownload).toHaveBeenCalledTimes(1)` と `expect(captured).toMatchObject({ isSyncing: false, error: null })` を確かめる。モックの中で `expect` を書くと、呼ばれない変異では一度も走らずに通り、失敗しても `download.ts` の `catch` に捕まって「ダウンロードの失敗」に化けるため。`Once` にするのは、`jest.clearAllMocks()` が実装を戻さないため（`jest.config.ts` に `restoreMocks`・`resetMocks` は無い）。
4. `{ reload: false }` で成功すると、再読み込みを呼ばない。
5. `{ reload: true }` で成功すると、再読み込みを 1 回呼ぶ。
6. リモートにデータが無いと、再読み込みを呼ばず、`code: "download-failed"` で失敗する（引数なし）。
7. タイムアウトすると、再読み込みを呼ばず、`code: "download-failed"` で失敗する（引数なし）。既存のタイムアウトのテストと同じく、`jest.useFakeTimers()` と、解決しない `mockGetOrCreateUser` を使い、`finally` で `jest.useRealTimers()` に戻す。

## テスト

- `TZ=Asia/Tokyo npx jest src/features/sync/__tests__/sync.download.test.ts`
- 変異の確認（本番のコードを scratch に控え、1 つずつ入れて、狙ったケースが落ちることを、ファイル全体と `-t` の単独実行で確かめる。落ちた理由は失敗のメッセージで確かめる。終わったら控えから書き戻し、`cmp` で一致を確かめる）:
  - 再読み込みの呼び出しを消す → ケース 1・2・3・5
  - 既定の値を `?? false` にする → ケース 1・2・3
  - 条件を反転する（`if (!shouldReload)`）→ ケース 1・2・3・4・5
  - `reload` の指定を無視して常に再読み込みする（`if (true)`）→ ケース 4
  - 再読み込みを 2 回呼ぶ → ケース 1・2・5（ケース 3 も回数で落ちる）
  - 再読み込みを `setSyncStatus(status)` の前に動かす → ケース 3
  - 再読み込みを `try` の最初の行（`setSyncStatus({ isSyncing: true, error: null })` の前）に動かす → ケース 3・6・7
  - 再読み込みを `catch` へ移す → ケース 1・2・3・5・6・7
- 完了条件の確認: `TZ=Asia/Tokyo npx jest src/features/sync/__tests__/sync.download.test.ts --coverage --collectCoverageFrom=src/features/sync/sync/download.ts` を実行し、`if (shouldReload)` の分岐と再読み込みの呼び出しの行が実行済み（Uncovered Line に出ず、Branch が 100%）であることを確かめる。実装の後は import が 1 行増えるので、カードの 80〜82 行目は 81〜83 行目になる。
- 全体の検証: `npm run verify`。

## 影響範囲

本番の振る舞いは変わらない（再読み込みの呼び方が、同じ中身の関数を通す形になるだけ）。`reloadAfterDownload` の中身（`window.location.reload()` の 1 行）は、上の理由で jsdom では確かめられないので、このカードでは扱わない。

呼び出し元の 2 か所（`useCloudSyncActions.ts`・`initialSync.ts`）が引数なしで呼び、既定の再読み込みに頼っていることも、このカードでは固定しない（それぞれのテストは引数を確かめていないので、`{ reload: false }` を足しても落ちない）。範囲は `download.ts` の分岐なので、別のカードの候補にする。

## 関係する知見

- L-175: 変異の確認で、変異が入ったこと・基準が通ること・落ちた理由を確かめる。モックの中で `expect` を書かないのも、落ちた理由が `catch` で別の失敗に化けないようにするため。
- L-179: 行を実行するだけでなく、呼ばれた回数と時点のステータスを固定する。
- L-616: ケース 3 は、呼ぶ前のステータスを「同期中・前のエラーあり」にしておき、既定値のままで時点の確認が偶然に通らないようにする。
- L-203: レビューでケースや変異を変えたら、この設計書とプランも同じ差分で直す。
