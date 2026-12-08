# 設定・同期画面の失敗時の扱い（アップロード失敗、同期履歴の適用・削除の失敗）のテスト 設計書

## 背景

設定画面のクラウド同期と、同期管理画面の同期履歴（スナップショット）の操作は、失敗したときに次のように振る舞う。

- `src/features/settings/state/useCloudSyncActions.ts`
  - `handleUploadToCloud`（6〜18 行目）: 確認の後、12 行目で `uploadToFirestore()` を待ち、成功なら 13 行目で `CLOUD_SYNC_MESSAGES.uploadSuccess` の alert を出す。reject なら 14〜17 行目の `catch` で、15 行目の `console.error(error)` と 16 行目の `CLOUD_SYNC_MESSAGES.uploadError` の alert を出す。文言は `src/features/settings/helpers/cloudSync.ts` の `CLOUD_SYNC_MESSAGES`。
- `src/features/sync/useSyncSnapshotActionHandlers.ts`
  - `handleApply`（22〜39 行目）: 24 行目で適用中の ID を立て、27 行目で `applySyncSnapshot(snapshotId)` を待つ。成功なら 28 行目で `applySuccess` の alert、29 行目で `reloadAfterDownload()`（`window.location.reload()`）を呼び、30 行目で `true` を返す。reject なら 31〜33 行目の `catch` で `applyFailed` の alert を出して `false` を返す。どちらでも 34〜36 行目の `finally` で `setActiveSnapshotId(null)` を呼ぶ。
  - `handleDelete`（41〜63 行目）: 43 行目の確認を断ると `false` を返す。確認の後、47 行目で削除中の ID を立て、50 行目で `deleteSyncSnapshot(snapshotId)` を待つ。成功なら 51〜53 行目で `setSnapshots` に一覧から除く関数を渡し、54 行目で `true` を返す。reject なら 55〜57 行目の `catch` で `deleteFailed` の alert を出して `false` を返す。`finally`（58〜60 行目）で `setActiveSnapshotId(null)` を呼ぶ。
  - 文言は `src/features/sync/locales/ja.json` の `snapshotManager`。

カード #49 は、アップロード失敗の `catch`（`useCloudSyncActions.ts` の 14〜17 行目）、適用失敗の `catch`（31〜34 行目）、削除失敗の `catch`（55〜58 行目）が未実行で、失敗したのに成功と表示する不具合や、失敗した後に再読み込みしてしまう不具合に気づけないとしている。

### カバレッジの実測（2026-12-08、`9ae5ab4`、変更前）

全体（`npx jest --coverage --collectCoverageFrom=<2 ファイル>`、1363 スイート・7474 件）と、対象の 2 つのテストファイルだけ（6 件）のどちらでも、未実行の行は同じだった。

| ファイル                           | 文     | 分岐 | 未実行の行     |
| ---------------------------------- | ------ | ---- | -------------- |
| `useCloudSyncActions.ts`           | 91.89% | 75%  | 15〜17         |
| `useSyncSnapshotActionHandlers.ts` | 91.3%  | 80%※ | 32〜34・56〜58 |

※ 2 ファイルだけで測ると 71.42%。lcov の分岐（BRDA）で count が 0 なのは、`useCloudSyncActions.ts` の 14 行目（upload の `catch`）と 27 行目（download の成功の続き）、`useSyncSnapshotActionHandlers.ts` の 31 行目・55 行目（2 つの `catch`）だった。

カードの行番号（14〜17・31〜34・55〜58）は、`catch` の行（14・31・55）を含めて書いている。v8 の数え方では、未実行の行は `catch` の中身の 15〜17・32〜34・56〜58 で、分岐は `catch` の位置の 14・31・55 行目に出る。今も未実行である。

### カードの書く振る舞いとコードの照合

この節のテスト名は変更前の名前で書いている。決めたこと 9 で名前を直し、今の名前は決めたこと 8 に書いた。

カードのケースは、どれも今のコードと合っている。ただし次の 3 点を補う。

1. **「false を返す」は、今の画面では使われていない。** `handleApply`・`handleDelete` は `Promise<boolean>` を返す（`syncSnapshotActionsResult.ts`・`syncManagementPageStateResult.ts` の型）が、唯一の呼び出し元の `SyncManagementPage.tsx`（97・107 行目）は `void handleApply(snapshot.id)` のように戻り値を捨てている。型の約束として固定する価値はあるので確かめるが、今のところ画面の振る舞いには出ない。
2. **成功の経路で `true` を返すことを確かめるテストが無い。** 既存の成功のテスト（「履歴適用成功時に通知とリロードを実行する」「履歴削除成功時に一覧から除外する」）は戻り値を見ていない。このままでは、失敗のテストの `toBe(false)` は「いつも `false` を返す」誤りと見分けられない。30 行目・54 行目の `return true` を `return false` にしても、既存のテストは通ることを実測した（変異 11・17）。
3. **削除の失敗で `setActiveSnapshotId(null)` を呼ぶことはカードに無い。** カードは適用の失敗にだけ `setActiveSnapshotId(null)` を書いているが、削除の `finally` も同じ形なので、削除の失敗でも確かめる。

カードの「`setSnapshots` は呼ばれず」「`reloadAfterDownload` は呼ばれず」「`uploadSuccess` は出ない」は、既存の成功のテストがそれぞれ呼ばれる・出ることを確かめている（「履歴削除成功時に一覧から除外する」の `setSnapshots`、「履歴適用成功時に通知とリロードを実行する」の `reloadAfterDownload` と `applySuccess`、「upload 成功時に upload を実行して成功 alert を出す」の `uploadSuccess`）。同じ準備で成功なら呼ばれるので、失敗のテストの「呼ばれない」には意味がある。

## 決めたこと

1. **本番のコードは変えない。** テストだけを足す。足すテストは今の振る舞いを固定するもので、足した時点で通るのが正しい。検知力は、各テストが狙いの変異で落ちることで確かめる（「変異の一覧」）。

2. **失敗のテストを 3 件足し、既存の成功のテスト 2 件に戻り値の確認を足す。** 戻り値の `false` を確かめる意味を持たせるため（「カードの書く振る舞いとコードの照合」の 2）、適用・削除の成功のテストに `true` を返すことの確認を足し、テスト名にも「true を返す」を足す（L-168）。成功のテスト 3 件に失敗の alert を出さない確認を足すことは、決めたこと 11 に書く。

3. **失敗の後の状態は、カードのケースに加えて次も確かめる。**
   - upload: `console.error` に reject した `error` が渡ること。既存の download の失敗のテストと同じ確認で、15 行目を消す変異を落とす。
   - 適用・削除: `setActiveSnapshotId` の呼び出しが `[["snapshot-1"], [null]]` であること（`finally` で適用中・削除中の表示を戻す）。`toHaveBeenLastCalledWith(null)` ではなく呼び出しの全体を比べ、`null` に戻す呼び出しが `try` の中にしか無い誤り（変異 10・16）で、受け取った値が `[["snapshot-1"]]` と出るようにする。
   - 適用: 成功の alert（`applySuccess`）を出さないこと。
   - 各失敗のテストで、まず失敗させた関数が `"snapshot-1"`（upload は 1 回）で呼ばれたことを確かめ、reject の経路に入ったことを前提として固定する。

4. **reject は `mockRejectedValueOnce` で、そのテストの中で使い切る。** 2 つのテストファイルの `beforeEach` は `jest.clearAllMocks()` だけで、`clearAllMocks` はモックの実装も `Once` のキューも消さない（L-169）。`afterEach` の `jest.restoreAllMocks()`（`useCloudSyncActions.test.tsx`）と `mockRestore()`（`useSyncSnapshotActionHandlers.test.tsx`）は、`spyOn` した `window.alert`・`window.confirm`・`console.error` だけを戻す（Jest 30.5.2）。持続する `mockRejectedValue` にすると、後のテストの upload・適用・削除まで失敗する。どの失敗のテストも、確認（`confirm`）を通って reject するモックを 1 回呼ぶので、`Once` はテストの中で使い切られる。既存の download の失敗のテストは持続する `mockRejectedValue` を使っているが、ファイルの最後のテストで、後に download を呼ぶテストが無いので今は漏れない。範囲の外なので変えない。

5. **reject を待ってから確かめる。** ハンドラは `act(async () => { … = await handler(…) })` の中で待つ。`catch` と `finally` はハンドラの Promise が解決する前に終わるので、`act` を抜けた時点で alert・`setActiveSnapshotId` の呼び出しはそろっている。

6. **同じテストで落ちる変異は、落ちる expect と受け取った値で見分けられるようにする（L-175）。** そのため expect の順と、入れる変異を次のように選んだ。
   - upload の失敗のテストの expect は、`uploadToFirestore` の呼び出し回数 → `uploadError` の alert → `uploadSuccess` の alert が無い → `console.error` の順。失敗を握りつぶす変異 1 は `uploadError` の expect で受け取った値が `uploadSuccess`、alert を消す変異 3 は同じ expect で呼び出し 0 回になり、見分けられる。`console.error` を先にすると、変異 1 と変異 4（`console.error` を消す）がどちらも `console.error` の expect で呼び出し 0 回になり、見分けられない。
   - 削除の失敗のテストの expect は、`deleteSyncSnapshot` の呼び出し → `deleteFailed` の alert → `setSnapshots` が呼ばれない → `setActiveSnapshotId` の呼び出し → 戻り値の順。失敗を握りつぶす変異 12 は alert の expect で呼び出し 0 回になる。そのため、alert の変異は「消す」ではなく「別の文言（`applyFailed`）にする」（変異 14）にし、受け取った値で見分ける。`setSnapshots` を先にすると、変異 12 と、`await` の前に一覧から除く変異 13 がどちらも `setSnapshots` の expect で 1 回呼ばれたことになり、見分けられない。
   - 適用の失敗のテストの expect は、`applySyncSnapshot` の呼び出し → `applyFailed` の alert → `applySuccess` の alert が無い → `reloadAfterDownload` が呼ばれない → `setActiveSnapshotId` の呼び出し → 戻り値の順。戻り値を最後に置き、`return false` を `return true` にする変異 9 と、失敗を握りつぶす変異 5（戻り値も `true` になる）を、別の expect で見分ける。

7. **失敗を握りつぶす変異は `await Promise.resolve(f()).catch(() => undefined)` の形で入れる。** 既定のモック（`jest.fn()`）は `undefined` を返すので、`await f().catch(…)` の形では成功のテストで `undefined.catch` が TypeError になり、`catch` に入って成功のテストが落ちる。それでは変異の狙い（成功は成功のまま、失敗だけを成功として扱う）と違う理由で落ちる（L-616 の偶然）。`Promise.resolve` で包むと、成功のテストは通り、失敗のテストだけが落ちることを実測した。既定のモックが `undefined` を返し、本物（Promise を返す）と違う点（L-171）は、既存のテストの準備のことで今回の範囲の外として変えない。将来、本番のコードを `f().catch(…)` や `.then(…)` の形に直すと、成功のテストがこの偽物のせいで TypeError で落ちるので、そのときは `beforeEach` で `mockResolvedValue(undefined)` を入れる（設計書のレビュー第 2 周）。

8. **追加先はカードの指名どおり。同じ関数の既存のテストの直後に置く。**
   - `src/features/settings/__tests__/useCloudSyncActions.test.tsx`: 「upload 成功時に upload を実行して成功 alert を出し、失敗の alert を出さず、error も記録しない」（元の名前は「upload 成功時に upload を実行して成功 alert を出す」）の直後（「confirm が false なら upload/download を中断する」の前）。テストは 3 件から 4 件になる。
   - `src/features/sync/__tests__/useSyncSnapshotActionHandlers.test.tsx`: 適用の失敗は「履歴適用成功時に通知とリロードを実行し、失敗の alert は出さず、true を返す」の直後、削除の失敗は「履歴削除成功時に一覧から除外し、失敗の alert は出さず、true を返す」の直後（「履歴削除をキャンセルした場合は削除しない」の前）。テストは 3 件から 5 件になる。
   - どちらのファイルも、既存のテストと同じ組み立て（`createCloudSyncActionsResult` のモックの引数からハンドラを取り出す形、`renderHook` で `useSyncSnapshotActionHandlers` を呼ぶ形）を使い、新しい部品は作らない。

9. **テスト名は確かめている中身に合わせる（L-168）。**
   - 「upload 失敗時に error を記録して失敗の alert を出し、成功の alert は出さない」
   - 「履歴適用失敗時に失敗の alert を出し、成功の alert もリロードもせず、適用中の表示を戻して false を返す」
   - 「履歴削除失敗時に失敗の alert を出し、一覧を変えず、削除中の表示を戻して false を返す」
   - 既存の 3 件は「upload 成功時に upload を実行して成功 alert を出し、失敗の alert を出さず、error も記録しない」「履歴適用成功時に通知とリロードを実行し、失敗の alert は出さず、true を返す」「履歴削除成功時に一覧から除外し、失敗の alert は出さず、true を返す」に直す（決めたこと 2・11・12）。

10. **範囲に含めないもの。**
    - download の成功の経路（`useCloudSyncActions.ts` の 26 行目の後、27 行目の分岐）: 失敗時の扱いではなく、成功時に alert を出さないことを確かめるテストも無いが、カードの範囲の外。
    - 削除の確認を断ったときの `return false`（44 行目）: 既存の「履歴削除をキャンセルした場合は削除しない」は戻り値を見ていないが、失敗時の扱いではない。
    - 成功のテストの `setSnapshots` に渡す関数の中身（一覧から対象だけを除くこと）: 既存のテストは `expect.any(Function)` だけを見ているが、成功の経路でカードの範囲の外。
    - `alert` 自体が throw したとき（`catch` の中の alert が throw すると、`finally` を通って reject する）: jsdom の `alert` はモックで、本番でも throw しない前提。
    - テストを足した後も、`useSyncSnapshotActionHandlers.ts` の 34・58 行目（`finally`）に count 0 の分岐が残る（分岐 80%）。count 0 の範囲は catch を閉じる `}` から `finally` の `{` まで（34・58 行目の 7〜17 列）で、catch が return せずに最後まで実行されて `finally` へ抜ける経路に付いている。catch は必ず `return false` するので、この経路はたどれない。33 行目の `return false` を一時的に外すと 34 行目の count 0 が消えることで確かめた（設計書のレビュー第 1 周）。行と文は 100% になる。

11. **成功のテスト 3 件に、失敗の alert を出さない確認を足す（プランのレビュー第 2 周）。** カードの「影響」は「失敗したのに成功と表示する」で、その裏返しの「成功したのに失敗と表示する」誤りは、足す失敗のテストでは落とせない。実測で、U 13 行目に `alert(CLOUD_SYNC_MESSAGES.uploadError)` を足す（変異 18）、H の `applyFailed` の alert を `catch` から `finally` へ移す（変異 19）、H 54 行目の前に `alert(texts.snapshotManager.deleteFailed)` を足す（変異 20）は、どれも既存のテストと、この確認を足す前のテストの全件で通った。そのため、既存の 3 件の成功のテスト（「upload 成功時に…」「履歴適用成功時に…」「履歴削除成功時に…」）に、`expect(window.alert).not.toHaveBeenCalledWith(<失敗の文言>)` を 1 行ずつ足し、テスト名に「失敗の alert は出さない（出さず）」を足す（L-168）。upload の成功のテストは、これまで変えない予定だったが、この確認のために直す。同じ準備で失敗なら失敗の文言が出ることは、足す失敗のテストが確かめているので、「出さない」には意味がある。

12. **upload の成功のテストに、`console.error` を呼ばない確認を足す（PR レビュー第 1 周）。** 変異 4（失敗で `console.error` を消す）の裏返しの「成功したのに失敗を記録する」誤りは、決めたこと 11 の確認では落とせない。実測で、U 12 行目の `await uploadToFirestore();` の後に `console.error("x");` を足す変異 21 は、この確認を足す前のテストの全件（4 件）で通った（生き残った）。そのため、upload の成功のテストの最後（`uploadError` の alert の `not.toHaveBeenCalledWith` の直後）に `expect(console.error).not.toHaveBeenCalled();` を足し、テスト名を「失敗の alert を出さず、error も記録しない」に直す（L-168）。同じ準備で失敗なら `console.error` に `error` が渡ることは、upload の失敗のテストが確かめているので、「呼ばない」には意味がある。適用・削除のハンドラは `console.error` を使わないので、その成功のテストには足さない。

## 確かめるケース

既定は、`window.confirm` が `true`、`window.alert`・`console.error` はモック、ID は `"snapshot-1"`。

1. upload の失敗（`useCloudSyncActions.test.tsx`）: `uploadToFirestore` を `mockRejectedValueOnce(error)` にしてハンドラを呼ぶ → `uploadToFirestore` が 1 回呼ばれ、alert に `uploadError` が出て、`uploadSuccess` は出ない。`console.error` に `error` が渡る。
2. 適用の成功（既存のテストに足す）: 今の確認に加え、alert に `applyFailed` が出ず、戻り値が `true`。
3. 適用の失敗: `applySyncSnapshot` を `mockRejectedValueOnce` にして `handleApply("snapshot-1")` → `applySyncSnapshot` が `"snapshot-1"` で呼ばれ、alert に `applyFailed` が出て `applySuccess` は出ない。`reloadAfterDownload` は呼ばれない。`setActiveSnapshotId` の呼び出しが `[["snapshot-1"], [null]]`。戻り値が `false`。
4. 削除の成功（既存のテストに足す）: 今の確認に加え、alert に `deleteFailed` が出ず、戻り値が `true`。
5. 削除の失敗: `deleteSyncSnapshot` を `mockRejectedValueOnce` にして `handleDelete("snapshot-1")` → `deleteSyncSnapshot` が `"snapshot-1"` で呼ばれ、alert に `deleteFailed` が出る。`setSnapshots` は呼ばれない。`setActiveSnapshotId` の呼び出しが `[["snapshot-1"], [null]]`。戻り値が `false`。
6. upload の成功（既存のテストに足す。決めたこと 11・12）: 今の確認に加え、alert に `uploadError` が出ない。`console.error` が呼ばれない。

テストは 3 件増え（ほかに既存の 3 件に expect を足す）、2 ファイルで 6 件から 9 件になる。

## 変異の一覧

行番号は今のコード（2026-12-08、`9ae5ab4`）で実測した。U は `src/features/settings/state/useCloudSyncActions.ts`、H は `src/features/sync/useSyncSnapshotActionHandlers.ts`。「全体」は足した後の対象のテストファイル全体（U は 4 件、H は 5 件）で落ちた件数、「既存」は足す前のテストファイル（どちらも 3 件）で落ちた件数。変異 1〜17 は、2026-12-08 に下書きのテスト（決めたこと 11 の確認を足す前の実装プランのコード）で全部を実際に入れて確かめた。変異 18〜20 は「既存」を同じ日に実測し（どれも 0）、「全体」は実装で実測した（どれも 1）。実装では 20 個すべてを仕上がったテストで入れ直し、表の「全体」と受け取った値のとおりに落ちることを確かめた（実装プランの「実装の結果」）。変異 21 は PR レビュー第 1 周で足した（決めたこと 12）。決めたこと 12 の確認を足す前のテスト（4 件）で全件通ることを実測し、確認を足した後に「全体」と受け取った値を実測した。あわせて U の変異 1〜4・18 を入れ直し、前と同じテスト・同じ expect・同じ受け取った値で落ちることを確かめた（実装プランの「実装の後に変わった点」）。「落ちるケース」の数字は「確かめるケース」の番号である。

| #   | ファイル・行 | 元                                                                              | 変異                                                                                                                           | 落ちるケース | 全体 | 既存 |
| --- | ------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------ | ---- | ---- |
| 1   | U 12         | `await uploadToFirestore();`                                                    | `await Promise.resolve(uploadToFirestore()).catch(() => undefined);`                                                           | 1            | 1    | 0    |
| 2   | U 12         | `await uploadToFirestore();`                                                    | `alert(CLOUD_SYNC_MESSAGES.uploadSuccess); await uploadToFirestore();`                                                         | 1            | 1    | 0    |
| 3   | U 16         | `alert(CLOUD_SYNC_MESSAGES.uploadError);`                                       | `void 0;`                                                                                                                      | 1            | 1    | 0    |
| 4   | U 15         | `console.error(error);`                                                         | `void error;`                                                                                                                  | 1            | 1    | 0    |
| 5   | H 27         | `await applySyncSnapshot(snapshotId);`                                          | `await Promise.resolve(applySyncSnapshot(snapshotId)).catch(() => undefined);`                                                 | 3            | 1    | 0    |
| 6   | H 27         | `await applySyncSnapshot(snapshotId);`                                          | `alert(texts.snapshotManager.applySuccess); await applySyncSnapshot(snapshotId);`                                              | 3            | 1    | 0    |
| 7   | H 27         | `await applySyncSnapshot(snapshotId);`                                          | `reloadAfterDownload(); await applySyncSnapshot(snapshotId);`                                                                  | 3            | 1    | 0    |
| 8   | H 32         | `alert(texts.snapshotManager.applyFailed);`                                     | `void 0;`                                                                                                                      | 3            | 1    | 0    |
| 9   | H 33         | `return false;`                                                                 | `return true;`                                                                                                                 | 3            | 1    | 0    |
| 10  | H 35・30     | 35 `setActiveSnapshotId(null);`・30 `return true;`                              | 35 `void 0;`・30 `setActiveSnapshotId(null); return true;`                                                                     | 3            | 1    | 0    |
| 11  | H 30         | `return true;`                                                                  | `return false;`                                                                                                                | 2            | 1    | 0    |
| 12  | H 50         | `await deleteSyncSnapshot(snapshotId);`                                         | `await Promise.resolve(deleteSyncSnapshot(snapshotId)).catch(() => undefined);`                                                | 5            | 1    | 0    |
| 13  | H 50         | `await deleteSyncSnapshot(snapshotId);`                                         | `setSnapshots((previous) => previous.filter((snapshot) => snapshot.id !== snapshotId)); await deleteSyncSnapshot(snapshotId);` | 5            | 1    | 0    |
| 14  | H 56         | `texts.snapshotManager.deleteFailed`                                            | `texts.snapshotManager.applyFailed`                                                                                            | 5            | 1    | 0    |
| 15  | H 57         | `return false;`                                                                 | `return true;`                                                                                                                 | 5            | 1    | 0    |
| 16  | H 59・54     | 59 `setActiveSnapshotId(null);`・54 `return true;`                              | 59 `void 0;`・54 `setActiveSnapshotId(null); return true;`                                                                     | 5            | 1    | 0    |
| 17  | H 54         | `return true;`                                                                  | `return false;`                                                                                                                | 4            | 1    | 0    |
| 18  | U 13         | `alert(CLOUD_SYNC_MESSAGES.uploadSuccess);`                                     | `alert(CLOUD_SYNC_MESSAGES.uploadSuccess); alert(CLOUD_SYNC_MESSAGES.uploadError);`                                            | 6            | 1    | 0    |
| 19  | H 32・35     | 32 `alert(texts.snapshotManager.applyFailed);`・35 `setActiveSnapshotId(null);` | 32 `void 0;`・35 `setActiveSnapshotId(null); alert(texts.snapshotManager.applyFailed);`                                        | 2            | 1    | 0    |
| 20  | H 54         | `return true;`                                                                  | `alert(texts.snapshotManager.deleteFailed); return true;`                                                                      | 4            | 1    | 0    |
| 21  | U 12         | `await uploadToFirestore();`                                                    | `await uploadToFirestore(); console.error("x");`                                                                               | 6            | 1    | 0    |

- 足す前のテストでは 21 個すべてが生き残る（21 は決めたこと 12 の確認を足す前のテストでも生き残った）。足した後は 21 個すべてが、狙いのケースの 1 件だけで落ちる。`-t` で狙いのテストだけを実行しても落ち、実行された件数は 1 件（U は 3 件、H は 4 件がスキップ）だった。
- 変異の意味:
  - 1・5・12: 失敗を握りつぶし、成功として続ける（カードの「失敗したのに成功と表示する」）。5 は再読み込みまでする。
  - 2・6: 成功の alert を、結果を待つ前に出す。
  - 7: 再読み込みを、結果を待つ前にする（カードの「失敗後に再読み込みしてしまう」）。
  - 13: 一覧から除くのを、結果を待つ前にする（楽観的な更新で、失敗しても戻さない）。
  - 3・8・14: 失敗の alert を出さない・別の文言を出す。
  - 4: 失敗の記録（`console.error`）を消す。
  - 9・15: 失敗でも `true` を返す。11・17: 成功でも `false` を返す（決めたこと 2 で足す確認が落とす）。
  - 10・16: 表示を戻す呼び出しを `finally` から成功の経路だけへ移す。2 行を書き換える。
  - 18〜20: 成功したのに失敗の alert を出す（カードの「失敗したのに成功と表示する」の裏返し。決めたこと 11）。18 は成功の alert の後に失敗の alert を足す、19 は失敗の alert を `catch` から `finally` へ移す（2 行を書き換える）、20 は `return true` の前に失敗の alert を足す。
  - 21: 成功したのに失敗を記録する（`console.error` を呼ぶ）。4 の裏返し（決めたこと 12）。
- 同じテストで落ちる変異の、落ちる expect と受け取った値（L-175）。`not.toHaveBeenCalledWith` が落ちたとき、Jest は期待に一致した呼び出しだけを `Received <何回目>:` で表示し、全体の回数を `Number of calls:` で表示する。呼び出しが 1 回だけでそれが一致したときは `Received` の行も出ない（2・6・18〜20。どれも実装で実測した）:

| 変異 | 落ちる expect                                              | 受け取った値                                                                                                                         |
| ---- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1    | `toHaveBeenCalledWith(uploadError)`                        | `uploadSuccess`（呼び出し 1 回）                                                                                                     |
| 2    | `not.toHaveBeenCalledWith(uploadSuccess)`                  | 一致した 1 回目だけが出る: `Received 1: "✅ クラウドへのアップロードが完了しました"`、`Number of calls: 2`                           |
| 3    | `toHaveBeenCalledWith(uploadError)`                        | 呼び出し 0 回                                                                                                                        |
| 4    | `console.error` の `toHaveBeenCalledWith(error)`           | 呼び出し 0 回                                                                                                                        |
| 5    | `toHaveBeenCalledWith(applyFailed)`                        | `applySuccess`（呼び出し 1 回）                                                                                                      |
| 6    | `not.toHaveBeenCalledWith(applySuccess)`                   | 一致した 1 回目だけが出る: `Received 1: "同期履歴を適用します。画面を再読み込みします。"`、`Number of calls: 2`                      |
| 7    | `reloadAfterDownload` の `not.toHaveBeenCalled()`          | 呼び出し 1 回                                                                                                                        |
| 8    | `toHaveBeenCalledWith(applyFailed)`                        | 呼び出し 0 回                                                                                                                        |
| 9    | 戻り値の `toBe(false)`                                     | `true`                                                                                                                               |
| 10   | `setActiveSnapshotId.mock.calls` の `toEqual`              | `[["snapshot-1"]]`（`null` に戻す呼び出しが無い）                                                                                    |
| 11   | 成功のテストの戻り値の `toBe(true)`                        | `false`                                                                                                                              |
| 12   | `toHaveBeenCalledWith(deleteFailed)`                       | 呼び出し 0 回                                                                                                                        |
| 13   | `setSnapshots` の `not.toHaveBeenCalled()`                 | 呼び出し 1 回                                                                                                                        |
| 14   | `toHaveBeenCalledWith(deleteFailed)`                       | `applyFailed`（呼び出し 1 回）                                                                                                       |
| 15   | 戻り値の `toBe(false)`                                     | `true`                                                                                                                               |
| 16   | `setActiveSnapshotId.mock.calls` の `toEqual`              | `[["snapshot-1"]]`                                                                                                                   |
| 17   | 成功のテストの戻り値の `toBe(true)`                        | `false`                                                                                                                              |
| 18   | 成功のテストの `not.toHaveBeenCalledWith(uploadError)`     | 一致した 2 回目だけが出る: `Received 2: "❌ アップロードに失敗しました。通信環境を確認して再度お試しください"`、`Number of calls: 2` |
| 19   | 成功のテストの `not.toHaveBeenCalledWith(applyFailed)`     | 一致した 2 回目だけが出る: `Received 2: "同期履歴の適用に失敗しました"`、`Number of calls: 2`                                        |
| 20   | 成功のテストの `not.toHaveBeenCalledWith(deleteFailed)`    | `Received` の行は出ない（呼び出しが一致した 1 回だけ）。`Number of calls: 1`                                                         |
| 21   | 成功のテストの `console.error` の `not.toHaveBeenCalled()` | `Expected number of calls: 0`、`Received number of calls: 1`、`1: "x"`                                                               |

同じテストで同じ expect で落ちるのは、1 と 3（受け取った値が `uploadSuccess` と 0 回）、5 と 8（`applySuccess` と 0 回）、12 と 14（0 回と `applyFailed`）で、受け取った値で見分けられる。同じ成功のテストで落ちる 11 と 19、17 と 20 は、落ちる expect が違う（戻り値の `toBe(true)` と、失敗の alert の `not.toHaveBeenCalledWith`）。upload の成功のテストで落ちる 18 と 21 も、落ちる expect が違う（`uploadError` の alert の `not.toHaveBeenCalledWith` と、`console.error` の `not.toHaveBeenCalled()`）。

## 等価な変異

失敗時の扱いの行で、入れても結果が変わらない変異は見つけていない。次の 2 つは考えたが、一覧から外した理由は等価だからではない。

- `catch` の中の失敗の文言を成功の文言にする（U 16 の `uploadError` → `uploadSuccess`、H 32 の `applyFailed` → `applySuccess`）: 等価ではなく、足すテストで落ちる。ただし変異 1・5（失敗を握りつぶす）と同じ expect・同じ受け取った値（成功の文言 1 回）で落ちるので、見分けられない組になる。カードの「失敗したのに成功と表示する」は、より起こりやすい 1・5 の形で確かめ、こちらは一覧に入れない。
- H 24・47 の `setActiveSnapshotId(snapshotId)` を消す: 失敗のテストの `setActiveSnapshotId.mock.calls` で落ちるが、成功のテストの `toHaveBeenNthCalledWith(1, "snapshot-1")` でも落ち、失敗時の扱いではないので一覧に入れない。

## 代替

- **失敗の後の状態を 1 つの `toEqual` でまとめて比べる**（`{ alerts, setSnapshotsCalls, activeIds, returned }` のような形）。どの変異でも受け取った値が全体で出て見分けやすいが、カードのケースの書き方（alert が出る、呼ばれない、false を返す）と対応しにくく、既存のテストの書き方とも違う。expect の順と変異の選び方で見分けられるようにした（決めたこと 6）。採らない。
- **成功のテストに `true` の確認を足さない。** カードの範囲は失敗時だけだが、足さないと失敗のテストの `toBe(false)` が「いつも false」と見分けられない（「カードの書く振る舞いとコードの照合」の 2）。採らない。
- **`setActiveSnapshotId` を `toHaveBeenLastCalledWith(null)` で確かめる**（既存の成功のテストの形）。変異 10・16 では最後の呼び出しが `"snapshot-1"` になるので落ちるが、`null` を 2 回呼ぶ誤りなど呼び出しの回数の違いを見分けられない。呼び出しの全体を比べる。採らない。
- **持続する `mockRejectedValue` と `afterEach` での `mockReset`。** 既存の download の失敗のテストの形に合わせられるが、後のテストへ漏れる危険を `afterEach` に頼ることになる。`Once` でテストの中で使い切る（決めたこと 4）。採らない。
- **`SettingsPage.sync.test.tsx`・`SyncManagementPage.test.tsx` の画面のテストで確かめる。** 画面の文言で確かめられるが、カードの追加先はフックのテストで、画面のテストはモックの準備が大きい。採らない。

## テスト

- 足した後、次で 2 ファイルの文・関数・行が 100% になることを確かめる（下書きで確かめた。分岐は `useCloudSyncActions.ts` が 88.88%（27 行目の download の成功の続き）、`useSyncSnapshotActionHandlers.ts` が 80%（34・58 行目の `finally`。決めたこと 10））。
  - `npx jest src/features/settings/__tests__/useCloudSyncActions.test.tsx src/features/sync/__tests__/useSyncSnapshotActionHandlers.test.tsx --coverage --collectCoverageFrom=src/features/settings/state/useCloudSyncActions.ts --collectCoverageFrom=src/features/sync/useSyncSnapshotActionHandlers.ts`（2 スイート・9 件）
- 変異は「変異の一覧」の 21 個を 1 つずつ入れる。手順は次のとおり（L-175）。
  - 変異を入れる前に、元のコードで 2 つのテストファイルが 4 件・5 件すべて通ることを確かめる。
  - 控えを取り、行番号を指定して書き換える（元と変異は環境変数で渡し、`perl -i -pe 's/\Q$ENV{FROM}\E/$ENV{TO}/ if $. == N'`）。`git checkout`・`git stash` は使わない。
  - `diff` で狙いの行だけ（10・16・19 は 2 行）が変わったことを確かめてから実行する。
  - 対象のテストファイル全体で落ちた件数が「全体」と同じで、狙いのケースが落ちたことを確かめる。失敗のメッセージで、狙った expect で落ちたことと受け取った値を確かめる。
  - `-t` で狙いのテストだけを実行して落ちること、実行された件数が 1 件であることを確かめる。
  - 控えから書き戻し、`cmp` で一致することを確かめる。
- `npm run verify` を通す。

## 影響範囲

テストだけを足し、既存の成功のテスト 3 件に失敗の alert を出さない確認（適用・削除の 2 件は戻り値の確認も、upload は `console.error` を呼ばない確認も）を足して名前を直す。本番の振る舞いは変わらない。`uploadToFirestore`・`applySyncSnapshot`・`deleteSyncSnapshot`・`reloadAfterDownload` は既存のテストと同じくモックで、本物の Firestore の失敗の形（エラーの種類）は確かめない（L-059）。ハンドラは reject の理由を見ずに同じ扱いをするので、エラーの種類で振る舞いは変わらない。

## 関係する知見

実装の前に `/Users/mash/Desktop/dev-flow-kit/lessons/review-lessons.md` の「優先度 A のチェックリスト」を確かめた。関係するのは次の項目。

- L-001（優先度 A）: 操作が成否を呼び出し元に伝えない・呼び出し元が結果を見ず、失敗でも成功扱いや後続処理（再読み込み）を行う。今回の中心で、失敗で成功の alert・再読み込み・一覧の更新をしないこと（変異 1・2・5〜7・12・13）と、成功で失敗の alert を出さず失敗を記録しないこと（変異 18〜21）と、成否を `boolean` で返すこと（変異 9・11・15・17）を固定する。ただし、呼び出し元の `SyncManagementPage.tsx` は戻り値を捨てている（「カードの書く振る舞いとコードの照合」の 1）。今は失敗の alert をハンドラの中で出すので画面の振る舞いは正しいが、呼び出し元が戻り値で後続の処理をするように変えるときは、そちらのテストも要る。
- L-002（優先度 A）: 「失敗」を「空」のように扱わない。削除の失敗で一覧から除かない（変異 13）。
- L-059（優先度 A）: モックしたテストでは本物を確かめられない（「影響範囲」）。
- L-065（優先度 A）: サブエージェントの「確認済み」をそのまま信じない。実装では、変異ごとの件数（全体・`-t`）と `cmp` の結果を記録して確かめる。

ほかに、優先度 B の次の項目を確かめた。

- L-168: テスト名は確かめている中身に合わせる（決めたこと 9）。「しない」「出さない」は、同じ準備で成功ならする・出すことを既存の成功のテストが確かめている。
- L-169: `clearAllMocks` は実装と `Once` のキューを消さない。reject は `Once` でテストの中で使い切る（決めたこと 4）。
- L-175: 変異の前提と、落ちた理由（expect と受け取った値）を確かめる。同じテストで落ちる変異を見分けられるように expect の順と変異を選んだ（決めたこと 6）。
- L-616: 偶然の一致で変異が落ちたように見えないようにする。`await f().catch(…)` の形の変異は、既定のモックが `undefined` を返すため成功のテストが TypeError で落ちる。`Promise.resolve` で包む形にした（決めたこと 7）。
- L-203: 文書の古さ。この設計書の行番号は `9ae5ab4` のもの。実装の途中でテストを移したり名前を変えたりしたら、この設計書と実装プランの該当箇所（決めたこと 8・9、変異の `-t` のパターン）も直す。

## 未確認の点

- 無い。実装の前に残っていた 2 点（変異の入れ直しと、全体での分岐の率）は、実装で確かめた。変異 20 個はどれも狙いのテスト 1 件だけで落ちた（PR レビュー第 1 周で足した変異 21 も同じ）。全体（1363 スイート）で測ると、分岐は `useCloudSyncActions.ts` が 88.88%（9 個のうち 8 個）、`useSyncSnapshotActionHandlers.ts` が 87.5%（16 個のうち 14 個）だった。2 ファイルだけで測ったとき（80%）と率が違うのは分岐の数え方が実行の範囲で変わるためで、count 0 の分岐は同じ 34・58 行目の 2 個である。結果の詳細は実装プランの「実装の結果」にある。
