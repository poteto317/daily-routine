# 不具合報告のかんばん起票と処理枠の確保の前提の検証のテスト 設計書

## 背景

不具合報告は、処理枠を確保（`claimBugReportProcessing`）してから、スクラムかんばんに起票（`createScrumBoardItem`）する。どちらも、本来の処理に入る前に前提を確かめる守りを持っている。

- `createScrumBoardItem`（`firebase-functions/src/bugReport/createScrumBoardItem.ts`）
  - 32〜40 行目: 宛先が HTTPS でない、URL にユーザー情報を含む、プロジェクト ID が正の整数でない、認証情報に「ユーザー名:」の形が無いときは、`fetch` の前に例外にする。Basic 認証の資格情報を平文や想定外の宛先へ送らないための守り。
  - 52〜56 行目: 列の取得が失敗したら、状態コードだけを含む例外にして、起票（POST）しない。
  - 61〜66 行目: 列の取得の応答が JSON でない、`columns` が配列でない、列に `null` が混ざっても読み飛ばし、結果として有効な Todo 列が見つからなければ例外にする。
- `claimBugReportProcessing`（`firebase-functions/src/bugReport/claimBugReportProcessing.ts`）
  - 38〜40 行目: プロジェクト ID が正の整数でなければ、トランザクションの前に例外にする。
  - 68〜70 行目: 報告に持ち主の UID（空でない文字列）が無ければ、利用枠を加算せずに例外にする。

2026-12-06 のカバレッジの確認で、これらの行と分岐はどのテストからも実行されていなかった（カード #44）。守りが壊れても気づけないので、テストを足す。本番のコードは変えない。

## 決めたこと

1. **本番のコードは変えない。** テストだけを足す。既存のテストの書き方（`createScrumBoardItem.test.ts` は日本語のテスト名と `global.fetch` の差し替え、`claimBugReportProcessing.test.ts` は英語のテスト名と偽の Firestore）に合わせる。
2. **設定値の検証の失敗は、例外の文言の全体の一致と `fetch` が 0 回であることで確かめる。** 文言は `/^…$/` の正規表現で全体を一致させる。これで、どの検証が拒んだかを取り違えず、例外の文言に資格情報が混ざらないことも同時に確かめる（L-017・L-027）。
3. **条件ごとに、その条件だけが拒む値を用意する（L-187・L-167）。** `||` でつないだ条件のそれぞれを外す変異が、どれかの行で必ず落ちるようにする。
   - 宛先: `http://`（プロトコルだけが拒む）、`https://reporter@…`（ユーザー名だけが拒む）、`https://:password@…`（パスワードだけが拒む）、`https://reporter:password@…`
   - プロジェクト ID: `0`（`<= 0` の境界）、`-1`、`1.5`（整数でない。`Number.isSafeInteger` だけが拒む）、`Number.MAX_SAFE_INTEGER + 1`（整数だが安全な範囲の外。`Number.isInteger` への変異を捕まえる）
   - 認証情報: `""` と `"reporter"`（区切りが無い。`indexOf` が -1）、`":password"`（区切りが先頭。`indexOf` が 0 で、`< 0` への変異だけを捕まえる）
   - Todo 列の `id`（64 行目）: `0`（`<= 0` の境界）、`-1`、`1.5` と `"1"`（`Number.isSafeInteger` だけが拒む。型が違う場合も分ける）、`Number.MAX_SAFE_INTEGER + 1`（`Number.isInteger` への変異を捕まえる）。PR レビューで足した。
4. **列の取得の失敗は、状態コードを含む文言の全体の一致、POST をしない（`fetch` が 1 回）、応答の本文を例外に含めないことで確かめる。** 応答の本文には秘密に見える文字列を入れ、文言の全体の一致で混ざっていないことを確かめる。
5. **Todo 列が無い・有効でないときの応答は、`columns` が `null`、本文が JSON でない、列に `null` だけがある、の 3 つと、`id` が不正な Todo 列だけがある 5 行を確かめる。** 前の 3 つは、それぞれ `Array.isArray` の偽の側、`board?.columns` の `?.`（`board` が `null`）、`column?.name` の `?.` の分岐を通す。`id` の 5 行は 64 行目の検証を通す（値は決めたこと 3 を参照。PR レビューで足した）。どれも `fetch` は 1 回だけ（POST しない）。
6. **処理枠の確保のプロジェクト ID の検証は、トランザクションを開始しないことで確かめる。** 偽の Firestore の `runTransaction` を `jest.spyOn` で見て、呼ばれないことを確かめる。報告は前と同じ、利用枠のドキュメントは作られないことも確かめる。値は `0`・`-1`・`1.5`・`Number.MAX_SAFE_INTEGER + 1`。
7. **報告の持ち主の UID が無いときは、利用枠も報告も変わらないことで確かめる。** UID は「無い」・`""`・`123`（文字列でない）の 3 つ。利用枠は前日までの値ではなく、今日の枠を既にいくらか使った状態（user 1、project 2）にして、加算されず前の値のままであることを `toEqual` で確かめる。報告も前と同じ（`status` は `pending` のまま、`processingAt` も無い）。
   - カードの「利用枠のドキュメントは作られない」は、既にある枠が前の値のままであることで確かめる。加算されれば値が変わるので、枠が無い状態から始めるより強い確かめ方になる。
   - 偽の Firestore はトランザクションの中の書き込みを commit のときにまとめて反映し、例外のときは何も反映しない。本物の Firestore も同じなので、検証の位置を加算の後ろへ移す変異は、このテストでは捕まえられない（例外になれば書き込みは捨てられる）。この変異は範囲外とする。

## 代替

- **本番のコードで検証を関数に分けて、その関数を直接テストする。** 本番のコードを変えることになり、カードの範囲（テストを足す）を超える。採らない。
- **`fetch` の差し替えの代わりに、テスト用の HTTP サーバーを立てる。** 既存のテストは `global.fetch` を差し替えていて、確かめたいのは `fetch` の前に拒むことと POST しないことなので、差し替えで足りる。採らない。

## 確かめるケース

`createScrumBoardItem.test.ts` に足す（日本語のテスト名）。既存の `params` を基にして、1 つの値だけを変える。どの行も `global.fetch` を `jest.fn()` に差し替えてから呼ぶ（既存の `afterEach` で元に戻る）。守りを外す変異を入れたときも、本物のネットワークへ資格情報を送らないため（L-1710）。

1. 宛先が `http://board.example.test`、`https://reporter@board.example.test`、`https://:password@board.example.test`、`https://reporter:password@board.example.test` → 例外「スクラムかんばんの HTTPS URL を設定してください」（全体の一致）、`fetch` は 0 回。
2. プロジェクト ID が `0`・`-1`・`1.5`・`Number.MAX_SAFE_INTEGER + 1` → 例外「スクラムかんばんのプロジェクト ID が不正です」、`fetch` は 0 回。`Number.MAX_SAFE_INTEGER + 1` はローカルレビューで足した。
3. 認証情報が `""`・`"reporter"`・`":password"` → 例外「スクラムかんばんの認証情報が未設定または不正です」、`fetch` は 0 回。
4. 列の取得が 500 で、本文が `"private response"` → 例外「スクラムかんばんの列を取得できません (status=500)」（全体の一致。本文を含まない）、`fetch` は 1 回（POST しない）。
5. 列の取得の応答が `{ columns: null }`、JSON でない本文（`"not json"`、状態 200）、`{ columns: [null] }` → 例外「スクラムかんばんに有効な Todo 列がありません」（全体の一致）、`fetch` は 1 回。 PR レビューで、`id` が `0`・`-1`・`1.5`・`"1"`・`Number.MAX_SAFE_INTEGER + 1` の Todo 列だけがある応答の 5 行を足した（期待は同じ文言と `fetch` 1 回）。

`claimBugReportProcessing.test.ts` に足す（英語のテスト名）。

6. プロジェクト ID が `0`・`-1`・`1.5`・`Number.MAX_SAFE_INTEGER + 1` → 例外 `Invalid SCRUM_BOARD_PROJECT_ID`。`runTransaction` は呼ばれない。報告は前と同じ、`bugReportProcessingBudgets/<projectId>_2026-11-22` は作られない。 `Number.MAX_SAFE_INTEGER + 1` はローカルレビューで足した。
7. 報告の UID が無い・`""`・`123` で、今日の枠を既に使った状態（user 1、project 2） → 例外 `Missing bug report owner`。報告は前と同じ、利用枠（user と project）は前の値のまま。UID が無い・`123` の行では、UID から作る user の枠のパスが決まらないので、project の枠と、元の持ち主（`first-user`）の user の枠が前のままであることを確かめる。`""` の行では、`userBudget("")`（`sha256("")` のパス）に user 1 を置き、前の値のままであることを確かめる。

## テスト

- ケース 1・2・3・5・6・7 は、行の違いだけなので `it.each` にする。
- 足した後、`TZ=Asia/Tokyo npx jest firebase-functions/src/bugReport/__tests__/createScrumBoardItem.test.ts firebase-functions/src/bugReport/__tests__/claimBugReportProcessing.test.ts --coverage --collectCoverageFrom='firebase-functions/src/bugReport/{createScrumBoardItem,claimBugReportProcessing}.ts'` で、2 つのファイルの未実行の文が 0 になることを確かめる。0 の分岐として残ってよいのは、`claimBugReportProcessing.ts` 25 行目の `snapshot.data()?.count` の `?.` だけ（`snapshot.exists` が真なら `data()` は必ず値を返すので通らない）。
- 本番のコードに次の変異を 1 つずつ入れ、狙ったケース（と行）だけが落ちることを確かめる。変異を入れる前に控えを取り、行番号を指定して書き換え、`diff` で狙いの 1 行だけが変わったことを確かめてから実行し、書き戻した後は `cmp` で一致すること、テストが全部通ることを確かめる（L-175）。
  1. 宛先の `baseUrl.protocol !== "https:"` を消す → ケース 1 の `http://` の行
  2. 宛先の `baseUrl.username` を消す → ケース 1 の `https://reporter@` の行
  3. 宛先の `baseUrl.password` を消す → ケース 1 の `https://:password@` の行
  4. プロジェクト ID の `projectId <= 0` を `projectId < 0` にする → ケース 2 の `0` の行
  5. プロジェクト ID の `!Number.isSafeInteger(projectId) ||` を消す → ケース 2 の `1.5` の行
  6. 認証情報の `<= 0` を `< 0` にする → ケース 3 の `":password"` の行
  7. 列の取得の `if (!boardResponse.ok)` の検査を消す → ケース 4
  8. 列の取得の例外の文言から `(status=${boardResponse.status})` を消す → ケース 4
  9. `board?.columns` の `?.` を `.` にする → ケース 5 の JSON でない行（`board` が `null` なので TypeError になり、文言が一致しない）
  10. `column?.name` を `column.name` にする → ケース 5 の `[null]` の行
  11. 処理枠の確保の `projectId < 1` を `projectId < 0` にする → ケース 6 の `0` の行
  12. 処理枠の確保の `!Number.isSafeInteger(projectId) ||` を消す → ケース 6 の `1.5` の行
  13. 処理枠の確保のプロジェクト ID の検証を `runTransaction` の中（先頭）へ移す → ケース 6 の全行（`runTransaction` が呼ばれる）
  14. 持ち主の UID の `typeof data.uid !== "string" ||` を消す → ケース 7 の UID が無い行と `123` の行（TypeError になり文言が一致しない）
  15. 持ち主の UID の `|| data.uid.length === 0` を消す → ケース 7 の `""` の行（例外にならず枠が加算される）
  16. かんばん起票の `Number.isSafeInteger(projectId)` を `Number.isInteger(projectId)` にする → ケース 2 の `Number.MAX_SAFE_INTEGER + 1` の行（ローカルレビューで足した）
  17. 処理枠の確保の `Number.isSafeInteger(projectId)` を `Number.isInteger(projectId)` にする → ケース 6 の `Number.MAX_SAFE_INTEGER + 1` の行（ローカルレビューで足した）
  18. Todo 列の `!Number.isSafeInteger(todo.id) ||`（64 行目）を消す → ケース 5 の `id` が `1.5`・`"1"`・`Number.MAX_SAFE_INTEGER + 1` の行（PR レビューで足した）
  19. Todo 列の `todo.id <= 0`（64 行目。`<= 0` は 4 か所あるので行番号を指定する）を `< 0` にする → ケース 5 の `id` が `0` の行（PR レビューで足した）
  20. Todo 列の `Number.isSafeInteger(todo.id)` を `Number.isInteger(todo.id)` にする → ケース 5 の `id` が `Number.MAX_SAFE_INTEGER + 1` の行（PR レビューで足した）
- `npm run typecheck:functions` と `npm run verify` を通す。

## 影響範囲

テストだけを足す。本番の振る舞いは変わらない。`fetch` と Firestore は偽物なので、本物のかんばんの API や Firestore のルールは確かめない。

## 関係する知見

- L-003: 取り消せない操作（資格情報の送信）を、失敗しうる条件の検証より先に実行しない。検証が `fetch` の前にあることを `fetch` の回数で固定する。
- L-017・L-027: 例外の文言に秘密を含めない。設定値の検証の失敗と列の取得の失敗の両方で、文言の全体の一致で確かめる。
- L-167・L-187: 条件ごとに、その条件だけが拒む入力を用意する。
- L-175: 変異の前提（適用されたか、基準が正常か、落ちた理由が狙いどおりか）を確かめる。
- L-1710: 守りを外す変異でも本物のネットワークへ出ないように、`fetch` を必ず差し替える。
- L-059: 偽の `fetch` と偽の Firestore では、本物のかんばんの API と Firestore のルールは確かめない（影響範囲のとおり）。
- L-616: テストのデータが偶然の性質で正しい実装と誤りを同じ結果にしない（例: `0` だけでなく `-1` も入れる、UID の空と型違いを分ける）。
