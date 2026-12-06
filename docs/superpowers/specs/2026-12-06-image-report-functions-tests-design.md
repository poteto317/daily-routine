# 画像付き不具合報告の Functions の入口のテスト（設計）

- 対象カード: スクラムかんばん #34「画像付き不具合報告の Functions の入口（imageReportFunctions）のテストを追加する」
- 日付: 2026-12-06

## 背景

- `firebase-functions/src/bugReport/imageIntake/imageReportFunctions.ts` は、どのテストからも読み込まれていない。この中の 3 つの関数は、どれも今はエクスポートしていない（Storage バケットが未整備のため。`docs/02-development/bug-report-secrets-config.md` の「切り替え」）。
  - `submitBugReportWithImages`（callable）
  - `cleanupExpiredBugReportImages`（15 分ごとのスケジュール）
  - `cleanupLateBugReportImage`（Storage の書き込み完了イベント）
- `imageReservations.ts` の `findDueReservations`（回収対象の予約の問い合わせ）も、どのテストからも呼ばれていない。
- 予約・確定・回収の中身（`reserveImages`・`submitReservedReport`・`reclaimExpiredImages`・`removeLateImage`）は、`__tests__/imageIntake.test.ts` で確かめ済み。足りないのは、入口が中身を正しい順と引数で呼ぶことの確認と、入口だけにある分岐（認証・UID の検査・1 件の失敗で回収を止めない）の確認。

## 目的

- 関数を再びエクスポートする前に、入口の認可と失敗時の振る舞いをテストで固定する。
- `imageReportFunctions.ts` のすべての行と、`findDueReservations` を実行する。

## 決めたこと

1. **テストを 1 ファイル足す。** `firebase-functions/src/bugReport/imageIntake/__tests__/imageReportFunctions.test.ts`。本番のコードは変えない。
2. **関数の作り方をモックで差し替える。** ファイルの 1 行目（どの import よりも前）に `/** @jest-environment node */` を置く（`imageIntake.test.ts` と同じ。ルートの Jest の既定は jsdom）。モックの形だけを `__tests__/functionEntrypoints.test.ts` に合わせる。`onCall`・`onSchedule`・`onObjectFinalized` は、受け取った設定と処理本体を `{ options, handler }` として返すモックにする。テストは `handler` を直接呼ぶ。`HttpsError` は `code` を持つ `Error` の子クラスのモックにする（`imageIntake.test.ts` と同じ）。`firebase-functions/logger` もモックにする。
3. **Storage は偽物にする。** `firebase-admin/storage` の `getStorage` をモックにし、`bucket(name?)` が偽のバケットを返すようにする。偽のバケットの `file(path, options?)` は、`save`・`delete` を `jest.fn` で持つ。呼ばれた順・パス・オプションを記録して確かめる。
4. **`submitBugReportWithImages` は、予約と確定の本物の処理に、偽の Firestore（`agentApi/__tests__/fakeFirestore.ts`）をつないで確かめる。** こうすると「予約が pending のまま残る」「報告ができる」を、Firestore に残った状態で確かめられる。`randomUUID` は `node:crypto` の部分モックで固定値（`report-1`）を返すようにし、`createHash` などはそのまま使う。
5. **回収の 2 つの入口は、中身（`imageCleanup` の `reclaimExpiredImages`・`removeLateImage`）をモックにする。** 中身は `imageIntake.test.ts` で確かめ済みなので、入口が渡す引数（`db`、予約の ID、削除の関数、時刻の関数）と、失敗を記録して次へ進むことだけを確かめる。
6. **`findDueReservations` は、`cleanupExpiredBugReportImages` の入口を通して、問い合わせを記録する小さな偽の Firestore で確かめる。** 単体の describe は置かない（このファイルは入口のテストで、`findDueReservations` の本体は `imageReservations.ts` にあるため。入口は本物の `findDueReservations` を動かすので、同じ確認が 2 か所に分かれない）。共通の `fakeFirestore.ts` には `where`・`limit` が無い。共通の部品に機能を足すより、このテストだけの記録用の偽物（`collection → where → orderBy → limit → get` の呼び出しを配列に残す）のほうが範囲が小さい。記録用の偽物は、`get()` が返す予約の ID をテストごとに受け取る。失敗のケースは `r1`・`r2`、`reclaimExpiredImages` へ渡す引数と削除の関数の確認は `r1` だけ、設定と問い合わせの形の確認は 0 件にする。入口が `findDueReservations(db, 固定の now)` の問い合わせを出すことも、この記録で確かめる。
7. **確かめるケース**（カードの「足りないテストケース」に、入口の設定と `cleanupLateBugReportImage` を足したもの）:
   - `submitBugReportWithImages`
     - `auth` が無い → `unauthenticated`。予約・利用枠（user と global）・`bugReports/report-1` がどれも作られず、`save` は 0 回。
     - `auth.uid` が `"a/b"`・`"x..y"` → `failed-precondition`。確かめる書き先は `unauthenticated` と同じ（どれも未作成、`save` は 0 回）。
     - 2 枚のうち 2 枚目の `save` が失敗 → 例外がそのまま投げられる。`save` のパスは予約の順に 2 回分（完全一致）。`bugReports/report-1` は作られず、予約は `pending`・回収の期限（`expiresAt`・`cleanupAt`）は 1 時間後のまま、`uid` と画像の参照（予約の順のパス・形式・サイズ）を保って残る（完全一致）。利用枠（user と global）には 2 枚分（count と bytes）が計上されたまま残る（回収は予約の期限切れで行う）。
     - 正常（2 枚）→ 既定のバケット（`bucket()` を引数なしで 1 回だけ取る）へ、予約のパスの順に、`contentType`・`resumable: false`・`timeout: 30_000`・`preconditionOpts: { ifGenerationMatch: 0 }` で保存する（パス・バイト列・設定の組を完全一致）。`{ reportId: "report-1" }` を返す。報告は、入力の `description`・`meta`、空の `title`・`stepsToReproduce`、`uid`、画像の参照（予約の順）、`status: "pending"`、サーバーの時刻の `createdAt`・`updatedAt` を持つ（完全一致。fields の取り違えを検出するため）。予約は `submitted` になり、保持の期限（`expiresAt`・`cleanupAt`）は 30 日後になる。
     - 設定: `region: "asia-northeast1"`・`timeoutSeconds: 180`・`concurrency: 2`・`memory: "512MiB"`。
   - `cleanupExpiredBugReportImages`
     - 今の時刻で、`bugReportImageReservations` に対し、`where("cleanupAt", "<=", now)`・`orderBy("cleanupAt")`・`limit(100)`・`get()` の順で問い合わせる（`findDueReservations` をこの入口を通して確かめる）。
     - 回収時刻を過ぎた予約について、`db`・予約の ID・削除の関数・今の時刻の関数（`Date.now`）を `reclaimExpiredImages` へ渡す。
     - 予約が 2 件あって 1 件目の `reclaimExpiredImages` が失敗しても、2 件目も回収する。失敗は `logger.error` に予約の ID とエラーの `code` を付けて記録する。
     - 渡す削除の関数は、入口の冒頭で取った既定のバケットで `file(path).delete({ ignoreNotFound: true })` を呼ぶ（別のバケットを取らない）。
     - 設定: `schedule: "every 15 minutes"`・`timeoutSeconds: 420`・`maxInstances: 1`・`region`。
   - `cleanupLateBugReportImage`
     - イベントの `name`・`generation` を `removeLateImage` に渡す。
     - 渡す削除の関数は、イベントの `bucket` のバケットで `file(path, { generation }).delete({ ignoreNotFound: true })` を呼ぶ。
     - `removeLateImage` が reject したら、handler も同じエラーで reject する（`retry: true` の再試行の前提。L-001）。
     - 設定: `region`・`bucket`（引数のバケット名）・`retry: true`。
8. **時刻は固定する。** `Date.now` を `jest.spyOn` で固定し、`afterEach` で `mockRestore` する。
9. **テストの間で状態を漏らさない。** 失敗の設定は `mockRejectedValueOnce` などの Once にする。偽のバケット・偽の Firestore・`reclaimExpiredImages`・`removeLateImage` の成功時の既定の実装は、`beforeEach` で毎回作り直すか設定し直す（`resetAllMocks` はモックのファクトリで作った `onCall` などの実装まで消すので使わない）。
10. **引数を使ったかが結果に出る値にする。**
    - 正常の 2 枚は `image/png` と `image/jpeg` の別の形式・別のバイト列にし、各 `save` のパス・バイト列・`contentType` の組が予約の順どおりかを完全一致で確かめる。
    - `cleanupLateBugReportImage` のイベントの `bucket` は、ファクトリの引数のバケット名とは別の名前にする。モックから受け取った削除の関数は、イベントの `name`・`generation` とは別の `path`・`generation` で呼んで確かめる。
    - `submitBugReportWithImages` と `cleanupExpiredBugReportImages` では、`bucket` が引数なしで（既定のバケットで）1 回だけ呼ばれることを確かめる（`storageBucket.mock.calls` が `[[]]`）。

## 残る制約

- `findDueReservations` の記録用の偽物で固定するのは、問い合わせの形（フィールド名・演算子・並び・件数）だけ。`cleanupAt <= now` の予約だけが返るという絞り込みの結果は、本物の Firestore でしか確かめられないので、このテストでは検証しない（L-059）。

## 範囲に含めないこと

- 関数のエクスポートを戻すこと（Storage の整備と合わせて別に行う）。
- `imageIntake.test.ts` で確かめ済みの、予約・確定・回収の中身のケース。
- 共通の `fakeFirestore.ts` の機能追加。

## 注意する知見

- L-180: テストが実装を固定したつもりになる。失敗の経路では「例外になる」だけでなく、Firestore と Storage に何が残ったか（残らなかったか）まで確かめる。
- L-001: 回収の 1 件の失敗が握りつぶされて消えないこと（ログに残ること）と、遅れて届いた画像の削除の失敗が外へ伝わることを確かめる。
- L-179: 行カバレッジは、実装を壊したらテストが落ちるかの代わりにならない。下の「テスト」の変異の確認を行う。
- L-169・L-643: テストの間でモックの設定やスパイを漏らさない（決めたこと 8・9）。
- L-059: 偽物で確かめられないことを「確かめた」と書かない（残る制約）。

## テスト

- 追加したテストが通ることと、`TZ=Asia/Tokyo npx jest firebase-functions/src/bugReport/imageIntake --coverage --collectCoverageFrom='firebase-functions/src/bugReport/imageIntake/imageReportFunctions.ts' --collectCoverageFrom='firebase-functions/src/bugReport/imageIntake/imageReservations.ts'` で、`imageReportFunctions.ts` の行が 100% になり、`findDueReservations` の行が実行されることを確かめる。
- 変異の確認: 次の変更をそれぞれ一時的に入れ、追加したテストが落ちることを確かめてから元に戻す。UID の検査を外す、回収の `try/catch` を外す、`logger.error` を消す、回収と遅れて届いた画像の削除のそれぞれで `ignoreNotFound` を外す（2 つ）、`bucket(data.bucket)` を `bucket()` にする、`{ generation }` を外す、`limit(100)` を変える、`ifGenerationMatch: 0` を外す、回収の削除の関数の中で `getStorage().bucket("other")` を取り直す（入口の冒頭で取ったバケットを使わない）。
- 全体の検証: `npm run verify:fast`。
