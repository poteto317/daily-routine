# 不具合報告のかんばん起票と処理枠の確保の前提の検証のテスト 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** かんばん起票の設定値の検証・列の取得の失敗・Todo 列が無い応答と、処理枠の確保のプロジェクト ID・持ち主の UID の検証を、条件ごとにテストで固定する。

**Architecture:** 本番のコードは変えない。既存の `createScrumBoardItem.test.ts`（`global.fetch` の差し替え）と `claimBugReportProcessing.test.ts`（偽の Firestore）に、それぞれ `it` を足す。

**Tech Stack:** TypeScript、Jest 30（`@jest-environment node`）

設計書: `docs/superpowers/specs/2026-12-07-bug-report-scrum-board-guards-design.md`

## ファイル

- 変更: `firebase-functions/src/bugReport/__tests__/createScrumBoardItem.test.ts`（設計書のケース 1〜5。`it.each` 4 つと `it` 1 つで 14 件（実装時点。ローカルレビューで 1 件、PR レビューで 5 件を足して 20 件））
- 変更: `firebase-functions/src/bugReport/__tests__/claimBugReportProcessing.test.ts`（設計書のケース 6・7。`it.each` 2 つで 6 件（実装時点。ローカルレビューで 1 件を足して 7 件））

本番のコード（`createScrumBoardItem.ts`・`claimBugReportProcessing.ts`）と偽の Firestore（`agentApi/__tests__/fakeFirestore.ts`）は変えない。

scratch の置き場所: `/private/tmp/claude-501/s/323146816349/scratchpad/impl44`

気をつける知見: L-003、L-017・L-027、L-059、L-167・L-187、L-175、L-616、L-1710（設計書の「関係する知見」）。

---

### Task 1: かんばん起票の前提の検証のテストを足す

**Files:**

- Modify: `firebase-functions/src/bugReport/__tests__/createScrumBoardItem.test.ts`

- [x] **Step 1: `describe("createScrumBoardItem")` の末尾（「壊れた作成応答の本文をエラーに含めない」の後）に足す**

どの行も、呼ぶ前に `global.fetch` を `jest.fn()` に差し替える（既存の `afterEach` で元に戻る。L-1710）。

```ts
it.each([
  "http://board.example.test",
  "https://reporter@board.example.test",
  "https://:password@board.example.test",
  "https://reporter:password@board.example.test",
])("宛先 %s には資格情報を送らない", async (origin) => {
  const fetchMock = jest.fn();
  global.fetch = fetchMock;

  await expect(createScrumBoardItem({ ...params, origin })).rejects.toThrow(
    /^スクラムかんばんの HTTPS URL を設定してください$/,
  );
  expect(fetchMock).not.toHaveBeenCalled();
});

it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1])(
  "プロジェクト ID %p では送信しない",
  async (projectId) => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock;

    await expect(
      createScrumBoardItem({ ...params, projectId }),
    ).rejects.toThrow(/^スクラムかんばんのプロジェクト ID が不正です$/);
    expect(fetchMock).not.toHaveBeenCalled();
  },
);

it.each(["", "reporter", ":password"])(
  "認証情報 %j では送信しない",
  async (credentials) => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock;

    await expect(
      createScrumBoardItem({ ...params, credentials }),
    ).rejects.toThrow(/^スクラムかんばんの認証情報が未設定または不正です$/);
    expect(fetchMock).not.toHaveBeenCalled();
  },
);

it("列を取得できなければ状態コードだけを伝え、起票しない", async () => {
  const fetchMock = jest
    .fn()
    .mockResolvedValueOnce(new Response("private response", { status: 500 }));
  global.fetch = fetchMock;

  await expect(createScrumBoardItem(params)).rejects.toThrow(
    /^スクラムかんばんの列を取得できません \(status=500\)$/,
  );
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it.each([
  ["columns が null", () => Response.json({ columns: null })],
  ["本文が JSON でない", () => new Response("not json", { status: 200 })],
  ["列が null だけ", () => Response.json({ columns: [null] })],
  [
    "Todo 列の id が 0",
    () => Response.json({ columns: [{ name: "Todo", id: 0 }] }),
  ],
  [
    "Todo 列の id が -1",
    () => Response.json({ columns: [{ name: "Todo", id: -1 }] }),
  ],
  [
    "Todo 列の id が 1.5",
    () => Response.json({ columns: [{ name: "Todo", id: 1.5 }] }),
  ],
  [
    "Todo 列の id が文字列",
    () => Response.json({ columns: [{ name: "Todo", id: "1" }] }),
  ],
  [
    "Todo 列の id が安全な範囲の外",
    () =>
      Response.json({
        columns: [{ name: "Todo", id: Number.MAX_SAFE_INTEGER + 1 }],
      }),
  ],
])("列の応答が壊れていれば（%s）起票しない", async (_, boardResponse) => {
  const fetchMock = jest.fn().mockResolvedValueOnce(boardResponse());
  global.fetch = fetchMock;

  await expect(createScrumBoardItem(params)).rejects.toThrow(
    /^スクラムかんばんに有効な Todo 列がありません$/,
  );
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
```

- [x] **Step 2: このファイルを実行する**

Run: `TZ=Asia/Tokyo npx jest firebase-functions/src/bugReport/__tests__/createScrumBoardItem.test.ts`
Expected: すべて PASS（既存の 5 件と足した 14 件の 19 件。実装時点。ローカルレビューの後は 20 件、PR レビューの後は 25 件）。

### Task 2: 処理枠の確保の前提の検証のテストを足す

**Files:**

- Modify: `firebase-functions/src/bugReport/__tests__/claimBugReportProcessing.test.ts`

- [x] **Step 1: `describe("claimBugReportProcessing")` の末尾（「does not reset corrupt counter」の後）に足す**

```ts
it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1])(
  "rejects project id %p before starting a transaction",
  async (projectId) => {
    const { db, get } = createFakeFirestore({ [reportPath]: report });
    const runTransaction = jest.spyOn(db, "runTransaction");

    await expect(
      claimBugReportProcessing(db, { ...defaults, projectId }),
    ).rejects.toThrow("Invalid SCRUM_BOARD_PROJECT_ID");

    expect(runTransaction).not.toHaveBeenCalled();
    expect(get(reportPath)).toEqual(report);
    expect(
      get(`bugReportProcessingBudgets/${projectId}_2026-11-22`),
    ).toBeUndefined();
  },
);

it.each([
  ["missing", undefined],
  ["empty", ""],
  ["not a string", 123],
])(
  "rejects a report whose owner UID is %s without charging",
  async (_, uid) => {
    const { db, get } = createFakeFirestore({
      [reportPath]: { ...report, uid },
      [projectBudget]: { count: 2 },
      [userBudget(report.uid)]: { count: 1 },
      [userBudget("")]: { count: 1 },
    });

    await expect(claimBugReportProcessing(db, defaults)).rejects.toThrow(
      "Missing bug report owner",
    );

    expect(get(reportPath)).toEqual({ ...report, uid });
    expect(get(projectBudget)).toEqual({ count: 2 });
    expect(get(userBudget(report.uid))).toEqual({ count: 1 });
    expect(get(userBudget(""))).toEqual({ count: 1 });
  },
);
```

期待値は初期値と別のオブジェクト（`{ ...report, uid }` を 2 回作る、`{ count: 2 }` をその場で書く）にする。偽の Firestore の `get` は初期値に渡したオブジェクトをそのまま返すので、本番がそのオブジェクトをその場で書き換えた場合に、同じ変数と比べると気づけない。偽の Firestore の `set`・`update` 自体は新しいオブジェクトを作るので、これは念のための用心。

- [x] **Step 2: このファイルを実行する**

Run: `TZ=Asia/Tokyo npx jest firebase-functions/src/bugReport/__tests__/claimBugReportProcessing.test.ts`
Expected: すべて PASS（既存の 21 件と足した 6 件の 27 件。実装時点。ローカルレビューの後は 28 件）。

- [x] **Step 3: lint と型検査**

Run: `npx eslint --max-warnings 0 firebase-functions/src/bugReport/__tests__/createScrumBoardItem.test.ts firebase-functions/src/bugReport/__tests__/claimBugReportProcessing.test.ts && npm run typecheck:functions`
Expected: エラーなし。`npm run typecheck` は `firebase-functions` を見ないので、`typecheck:functions` を使う。型エラー（例: `createFakeFirestore` の初期値の型と `uid: number`、`jest.spyOn(db, "runTransaction")`）が出たら、テストの意図（値と確かめる内容）を変えずに型だけを合わせ、変えた点をこのプランの「実装の結果」に書く。変えた場合は、Step 1 のコードのブロックも同じに直す。

### Task 3: カバレッジと変異で確かめる

**Files:** なし（確かめるだけ。本番のコードは最後に必ず書き戻す）

- [x] **Step 1: カバレッジ**

Run: `TZ=Asia/Tokyo npx jest firebase-functions/src/bugReport/__tests__/createScrumBoardItem.test.ts firebase-functions/src/bugReport/__tests__/claimBugReportProcessing.test.ts --coverage --coverageReporters=json --coverageReporters=text --coverageDirectory=/private/tmp/claude-501/s/323146816349/scratchpad/impl44/cov --collectCoverageFrom='firebase-functions/src/bugReport/{createScrumBoardItem,claimBugReportProcessing}.ts'`
Expected: 46 件 PASS（実装時点。ローカルレビューの後は 48 件、PR レビューの後は 53 件）。2 つのファイルとも未実行の文は 0。`coverage-final.json` の `b` で 0 の分岐は、`claimBugReportProcessing.ts` 25 行目の `snapshot.data()?.count` の `?.` だけ。

- [x] **Step 2: 変異**

2 つの本番のファイルを `impl44/orig/` に控え、控えた直後に 2 つのテストのファイルが PASS することを確かめる。設計書の「テスト」の変異 15 種（実装時点。16・17 種目はローカルレビューで、18〜20 種目は PR レビューで足した。「実装の後に変わった点」を参照）を 1 つずつ入れる。それぞれ、`cmp` で控えと違うことを確かめてから、2 つのテストのファイルの実行と、狙ったケースの `-t` の単独実行で、狙ったケース（と行）だけが落ち、失敗の理由が狙いどおり（文言の不一致・`fetch` の回数・`runTransaction` の呼び出し・例外にならない、など）であることを見る。変異ごとに `diff` で控えと比べ、変わったのが狙いの 1 行だけであることを確かめる。書き換えは行番号を指定して行う（例: 変異 6 は `sed -i '' '38s/<= 0/< 0/'`。`createScrumBoardItem.ts` には `<= 0` が 35・38・64・96 行目の 4 か所あり、行を指定しないとすべて書き換わる）。毎回控えから書き戻して `cmp` で一致を確かめる（L-175。`git checkout`・`git stash` は使わない）。15 種を終えて書き戻した後、2 つのテストのファイルが PASS することを確かめる。変異 9・14 は型検査では型エラーになる書き換えだが、jest は実行できるので確かめに差し支えない。

- [x] **Step 3: 全体の検証**

Run: `npm run verify > /private/tmp/claude-501/s/323146816349/scratchpad/impl44/verify.txt 2>&1; echo "exit=$?"`
Expected: 終了コード 0（lint・型検査・Jest・本番ビルド）。出力が無いまま終了コード 1 になった場合は、出力のファイルを確かめてからもう一度実行し、結果を「実装の結果」に書く。

- [x] **Step 4: 結果を書く**

このプランの末尾に「## 実装の結果」を足し、件数、カバレッジ（0 の分岐）、変異 15 種（実装時点）の表（変異・変わった行番号・全体の Tests: 行・`-t` の Tests: 行・落ちたテスト・失敗の理由）、verify の結果を書く。チェックボックスを `[x]` にする。コミットはしない。

## 実装の結果

（実装時点の記録。後の変更と、変更の後に確かめ直した結果は「実装の後に変わった点」を参照。）

- 件数: `createScrumBoardItem.test.ts` 19 件（既存 5 + 追加 14）、`claimBugReportProcessing.test.ts` 27 件（既存 21 + 追加 6）、合わせて 46 件 PASS（`TZ=Asia/Tokyo`）。
- lint（`eslint --max-warnings 0`）と `npm run typecheck:functions` はエラーなし。型を合わせる書き換えは不要だった（Step 1 のコードのまま）。
- カバレッジ: 2 つのファイルとも文・行・関数は 100%。0 の分岐は `claimBugReportProcessing.ts` 25 行目の `snapshot.data()?.count` の `?.`（`branch[0]`）の 1 つだけ。`createScrumBoardItem.ts` の分岐は 100%。
- 変異: 控えを取った直後に 46 件 PASS を確かめた。どの変異も `cmp` で控えと違うこと、`diff` で狙いの行だけが変わったことを確かめてから実行し、毎回控えから書き戻して `cmp` で一致を確かめた。15 種を終えた後も 46 件 PASS、`git diff` で本番の 2 つのファイルに差分は無い。`-t` は 2 つのテストのファイルに対して実行した。

| 変異                                                  | 変わった行                                                        | 全体の Tests:       | `-t` の Tests:       | 落ちたテスト                                 | 失敗の理由                                                                                                                                                         |
| ----------------------------------------------------- | ----------------------------------------------------------------- | ------------------- | -------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. `baseUrl.protocol !== "https:" \|\|` を消す        | `createScrumBoardItem.ts` 32                                      | 1 failed, 45 passed | 1 failed, 45 skipped | 宛先 `http://board.example.test`             | 検証を通り `fetch` を呼び、偽の `fetch` の戻り値 `undefined` の `.ok` で TypeError。文言が一致しない                                                               |
| 2. `baseUrl.username \|\|` を消す                     | `createScrumBoardItem.ts` 32                                      | 1 failed, 45 passed | 1 failed, 45 skipped | 宛先 `https://reporter@board.example.test`   | 同上（`fetch` に進み文言が一致しない）                                                                                                                             |
| 3. `\|\| baseUrl.password` を消す                     | `createScrumBoardItem.ts` 32                                      | 1 failed, 45 passed | 1 failed, 45 skipped | 宛先 `https://:password@board.example.test`  | 同上                                                                                                                                                               |
| 4. `projectId <= 0` → `< 0`                           | `createScrumBoardItem.ts` 35                                      | 1 failed, 45 passed | 1 failed, 45 skipped | プロジェクト ID 0                            | 同上                                                                                                                                                               |
| 5. `!Number.isSafeInteger(projectId) \|\|` を消す     | `createScrumBoardItem.ts` 35                                      | 1 failed, 45 passed | 1 failed, 45 skipped | プロジェクト ID 1.5                          | 同上                                                                                                                                                               |
| 6. 認証情報の `<= 0` → `< 0`                          | `createScrumBoardItem.ts` 38                                      | 1 failed, 45 passed | 1 failed, 45 skipped | 認証情報 `":password"`                       | 同上                                                                                                                                                               |
| 7. `if (!boardResponse.ok)` → `if (false)`            | `createScrumBoardItem.ts` 52                                      | 1 failed, 45 passed | 1 failed, 45 skipped | 列を取得できなければ…                        | 文言が「有効な Todo 列がありません」になり一致しない                                                                                                               |
| 8. ` (status=${boardResponse.status})` を消す         | `createScrumBoardItem.ts` 54                                      | 1 failed, 45 passed | 1 failed, 45 skipped | 列を取得できなければ…                        | 文言が「列を取得できません」だけになり一致しない                                                                                                                   |
| 9. `board?.columns` → `board.columns`                 | `createScrumBoardItem.ts` 61                                      | 1 failed, 45 passed | 1 failed, 45 skipped | 列の応答が壊れていれば（本文が JSON でない） | `null` の `columns` を読んで TypeError。文言が一致しない                                                                                                           |
| 10. `column?.name` → `column.name`                    | `createScrumBoardItem.ts` 62                                      | 1 failed, 45 passed | 1 failed, 45 skipped | 列の応答が壊れていれば（列が null だけ）     | `null` の `name` を読んで TypeError。文言が一致しない                                                                                                              |
| 11. `projectId < 1` → `< 0`                           | `claimBugReportProcessing.ts` 38                                  | 1 failed, 45 passed | 1 failed, 45 skipped | rejects project id 0                         | 例外にならず `true` で解決                                                                                                                                         |
| 12. `!Number.isSafeInteger(projectId) \|\|` を消す    | `claimBugReportProcessing.ts` 38                                  | 1 failed, 45 passed | 1 failed, 45 skipped | rejects project id 1.5                       | 例外にならず `true` で解決                                                                                                                                         |
| 13. 38〜40 行目の検証を `runTransaction` の先頭へ移す | `claimBugReportProcessing.ts` 38〜40 を削除、52 の後に 3 行を追加 | 3 failed, 43 passed | 3 failed, 43 skipped | rejects project id 0・-1・1.5                | `runTransaction` が 1 回呼ばれる                                                                                                                                   |
| 14. `typeof data.uid !== "string" \|\|` を消す        | `claimBugReportProcessing.ts` 68                                  | 2 failed, 44 passed | 2 failed, 44 skipped | owner UID is missing・not a string           | missing は `undefined` の `.length` で TypeError、`123` は `.length` が `undefined` で検証を通り `createHash().update(123)` で TypeError。どちらも文言が一致しない |
| 15. `\|\| data.uid.length === 0` を消す               | `claimBugReportProcessing.ts` 68                                  | 1 failed, 45 passed | 1 failed, 45 skipped | owner UID is empty                           | 例外にならず `true` で解決（枠が加算される）                                                                                                                       |

- 変異 13 は行の移動なので、`diff` では削除 3 行と追加 3 行になる（狙いどおり）。ほかの 14 種は 1 行だけが変わった。
- verify: `npm run verify > …/impl44/verify.txt 2>&1; echo "exit=$?"` は `exit=0`（1 回目で出力あり。lint・型検査・Jest 1363 suites / 7386 tests PASS・本番ビルド成功）。
- 補足: `prettier --check` で `claimBugReportProcessing.test.ts` の既存の 62〜64 行目（`processBugReport(report, deps)` の `await expect(...)`）が整形の対象と出る。HEAD の時点から整形されていない既存のコードで、今回足したコードではないため、変えていない。

## 実装の後に変わった点

- ローカルレビューの第 1 周で、`Number.isSafeInteger` を `Number.isInteger` にする変異が、どのテストでも落ちないと分かった。`1.5` は整数でないことしか確かめていなかったため。両方のプロジェクト ID の `it.each` に `Number.MAX_SAFE_INTEGER + 1` を足した（件数は 2 件増えて、`createScrumBoardItem.test.ts` は 20 件、`claimBugReportProcessing.test.ts` は 28 件）。上の Task 1・Task 2 のコードもそれに合わせて直した。変異 16・17（設計書）を行番号を指定して 1 つずつ入れ、`diff` で 1 行だけが変わったことを確かめてから実行した。どちらも全体で 1 failed, 47 passed で、落ちたのは足した行だけだった（16 は検証を通って偽の `fetch` の戻り値 `undefined` を読んで TypeError になり文言が一致しない、17 は例外にならず枠を確保して `true` で解決する）。書き戻して `cmp` の一致と 48 件の PASS を確かめた。変異 13（検証をトランザクションの中へ移す）も入れ直し、ケース 6 の 4 行（0・-1・1.5・`9007199254740992`）が落ちる（4 failed, 44 passed）ことを確かめた。カバレッジは変わらない（2 つのファイルとも未実行の文は 0、0 の分岐は `claimBugReportProcessing.ts` 25 行目だけ）。`npm run verify` もやり直し、終了コード 0（Jest 7388 件 PASS、本番ビルド成功）だった。
- PR レビューの第 1 周で、Todo 列の `id` の検証（`createScrumBoardItem.ts` 64 行目の `!Number.isSafeInteger(todo.id) || todo.id <= 0`）を外す変異が、どのテストでも落ちないと分かった（足した列の応答のケースは、どれも Todo 列が見つからない側で拒まれていた）。列の応答の `it.each` に、`id` が `0`・`-1`・`1.5`・`"1"`・`Number.MAX_SAFE_INTEGER + 1` の Todo 列だけがある 5 行を足した（`createScrumBoardItem.test.ts` は 25 件、2 つのファイルで 53 件）。上の Task 1 のコードもそれに合わせて直した。変異 18〜20（設計書）は、64 行目を行番号を指定して書き換えて確かめた。18（`!Number.isSafeInteger(todo.id) ||` を消す）は `1.5`・文字列・範囲外の 3 行、19（`todo.id <= 0` を `< 0` にする）は `0` の行、20（`Number.isInteger` にする）は範囲外の行だけが落ちた（どれも 2 回目の偽の `fetch` の戻り値 `undefined` を読んで TypeError になり、文言が一致しない）。書き戻して `cmp` の一致と 53 件の PASS を確かめ、`npm run verify` もやり直して終了コード 0（Jest 7393 件 PASS）だった。
