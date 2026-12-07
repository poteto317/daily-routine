# 作業記録の保存処理（storageSessions）の境界のテスト 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 作業記録の追加・更新・削除の「今日の履歴が無い」「ID が無い」「前日の記録」の境界と、作業名での絞り込み・集計を、テストで固定する。

**Architecture:** 本番のコードは変えない。`storage.sessions-and-stats.test.ts` の末尾に新しい `describe` を足す。保存先（`@/lib/storage/core`）は既存どおり自動モックで、履歴は各テストで `mockGetStorageItem.mockReturnValue` に渡す。

**Tech Stack:** TypeScript、Jest 30（jsdom）

設計書: `docs/superpowers/specs/2026-12-07-storage-sessions-boundaries-design.md`

## ファイル

- 変更: `src/features/work-tracker/__tests__/storage.sessions-and-stats.test.ts`（設計書のケース 1〜8。`it.each` 1 つ（2 件）と `it` 7 つで 9 件。実装時点。ローカルレビューでケース 4 を `it.each` の 2 件にして 10 件。`it.each` 2 つ（各 2 件）と `it` 6 つ。PR レビューの後は 12 件で、`it` は 8 つ）

本番のコード（`storageSessions.ts`・`storageStats.ts`・`storageData.ts`）と `storage.test-utils.ts` は変えない。

scratch の置き場所: `/private/tmp/claude-501/s/323146816349/scratchpad/impl46`

気をつける知見: L-059、L-169、L-171、L-175、L-616（設計書の「関係する知見」）。

---

### Task 1: 作業記録の保存の境界と、作業名での絞り込み・集計のテストを足す

**Files:**

- Modify: `src/features/work-tracker/__tests__/storage.sessions-and-stats.test.ts`

- [x] **Step 1: import を足す**

先頭の `import { … } from "../storage";` に `getSessionsByWorkName` と `getWorkNameStats` を足す（アルファベット順に並べる）。

```ts
import {
  addWorkSession,
  deleteWorkSession,
  getAllWorkSessions,
  getSessionsByWorkName,
  getTemplateStats,
  getTodayWorkSessions,
  getWorkNameStats,
  updateWorkSession,
} from "../storage";
```

- [x] **Step 2: ファイルの末尾（既存の `describe("work-tracker storage sessions/stats")` の閉じ括弧の後）に足す**

偽物の `getStorageItem` は同じオブジェクトを返し、本番はそれを書き換えてから保存する。期待は毎回 `session(...)` で新しく作った値で持ち、渡したオブジェクトを使い回さない（設計書の決めたこと 4）。

```ts
describe("work-tracker storage sessions の境界", () => {
  beforeEach(() => setupDefaultStorageMocks());

  const session = (
    id: string,
    workName: string,
    createdAt: string,
    duration?: number,
  ) => ({
    id,
    workTemplateId: "t1",
    workName,
    createdAt,
    ...(duration === undefined ? {} : { duration }),
  });
  const yesterdaySession = () =>
    session("s1", "設計", "2026-02-11T09:00:00.000Z");
  const todaySession = () => session("s2", "実装", "2026-02-12T09:00:00.000Z");

  it("今日の履歴が無い日に追加すると、今日の配列を作り、他の日はそのまま保存する", () => {
    mockGetStorageItem.mockReturnValue({
      "2026-02-11": [yesterdaySession()],
    } as never);

    addWorkSession(todaySession() as never);

    expect(mockSetStorageItem).toHaveBeenCalledTimes(1);
    expect(mockSetStorageItem).toHaveBeenLastCalledWith("work-sessions", {
      "2026-02-11": [yesterdaySession()],
      "2026-02-12": [todaySession()],
    });
  });

  it("今日の履歴がある日に追加すると、元の記録の後ろに足す", () => {
    const earlier = () => session("s0", "設計", "2026-02-12T08:00:00.000Z");
    mockGetStorageItem.mockReturnValue({ "2026-02-12": [earlier()] } as never);

    addWorkSession(todaySession() as never);

    expect(mockSetStorageItem).toHaveBeenLastCalledWith("work-sessions", {
      "2026-02-12": [earlier(), todaySession()],
    });
  });

  // 偽物は同じオブジェクトを返すので、更新と削除は別のテストにして互いの書き換えに頼らない
  it.each([
    ["更新", () => updateWorkSession("s1", { notes: "前日のメモ" })],
    ["削除", () => deleteWorkSession("s1")],
  ])("今日の履歴が無い日の%sは、例外を投げず保存もしない", (_label, act) => {
    mockGetStorageItem.mockReturnValue({
      "2026-02-11": [yesterdaySession()],
    } as never);

    expect(act).not.toThrow();
    expect(mockSetStorageItem).not.toHaveBeenCalled();
  });

  it("今日の履歴に無い ID の更新は保存しない", () => {
    mockGetStorageItem.mockReturnValue({
      "2026-02-12": [todaySession()],
    } as never);

    updateWorkSession("missing", { notes: "メモ" });

    expect(mockSetStorageItem).not.toHaveBeenCalled();
  });

  it("前日の記録の ID を削除しても、前日の記録は残る（今の仕様）", () => {
    mockGetStorageItem.mockReturnValue({
      "2026-02-11": [yesterdaySession()],
      "2026-02-12": [todaySession()],
    } as never);

    deleteWorkSession("s1");

    expect(mockSetStorageItem).toHaveBeenLastCalledWith("work-sessions", {
      "2026-02-11": [yesterdaySession()],
      "2026-02-12": [todaySession()],
    });
  });

  // 日付のキーを古い順に入れ、取り出した並びが期待（新しい順）の逆になるようにする
  const historyByWorkName = () => ({
    "2026-02-10": [
      session("a", "設計", "2026-02-10T09:00:00.000Z", 60),
      session("x", "基本設計", "2026-02-10T10:00:00.000Z", 30),
    ],
    "2026-02-11": [
      session("y", "設計レビュー", "2026-02-11T08:00:00.000Z", 45),
      session("b", "設計", "2026-02-11T09:00:00.000Z"),
    ],
    "2026-02-12": [session("c", "設計", "2026-02-12T09:00:00.000Z", 90)],
  });

  it("作業名が完全に一致する記録だけを新しい順に返す", () => {
    mockGetStorageItem.mockReturnValue(historyByWorkName() as never);

    expect(getSessionsByWorkName("設計").map(({ id }) => id)).toEqual([
      "c",
      "b",
      "a",
    ]);
  });

  it("作業名の集計は、一致する記録の所要時間を新しい順に渡し、その結果を返す", () => {
    mockGetStorageItem.mockReturnValue(historyByWorkName() as never);
    // setupDefaultStorageMocks は calculateSessionStats を置き直さないので、既存と違う値を決める
    mockCalculateSessionStats.mockReturnValue({
      count: 3,
      total: 150,
    } as never);

    expect(getWorkNameStats("設計")).toEqual({ count: 3, total: 150 });
    expect(mockCalculateSessionStats).toHaveBeenCalledWith([90, 0, 60]);
  });

  it("今日の履歴が無ければ、今日の記録は空の配列", () => {
    mockGetStorageItem.mockReturnValue({
      "2026-02-11": [yesterdaySession()],
    } as never);

    expect(getTodayWorkSessions()).toEqual([]);
  });
});
```

- [x] **Step 3: 実行して全件の PASS を確かめる**

Run: `npx jest src/features/work-tracker/__tests__/storage.sessions-and-stats.test.ts`
Expected: 11 件 PASS（既存の 2 件と足した 9 件。実装時点。ローカルレビューの後は 12 件、PR レビューの後は 14 件）。

- [x] **Step 4: カバレッジを確かめる**

Run: `npx jest src/features/work-tracker/__tests__/storage.sessions-and-stats.test.ts --coverage --collectCoverageFrom='src/features/work-tracker/{storageSessions,storageStats}.ts'`
Expected: `storageSessions.ts` は文・分岐・関数・行が 100%。`storageStats.ts` で 0 の分岐は 9 行目（範囲外）だけで、15〜19 行目は実行される。

- [x] **Step 5: 変異を入れて、狙ったケースが落ちることを確かめる**

設計書の「テスト」の変異 11 種を 1 つずつ入れる（実装時点。12 種目はローカルレビューで、13〜15 種目は PR レビューで足した）。

1. `mkdir -p /private/tmp/claude-501/s/323146816349/scratchpad/impl46 && cp src/features/work-tracker/storageSessions.ts src/features/work-tracker/storageStats.ts /private/tmp/claude-501/s/323146816349/scratchpad/impl46/`（最初の 1 回だけ）。元のコードで Step 3 が通ることを確かめておく。
2. 行番号を指定して書き換える。`perl -i -pe 's/\Q<元>\E/<変異>/ if $. == N' <ファイル>` のように `if $. == N` で行を限り、元の文字列は `\Q…\E` で囲む（`(`・`)`・`||` を正規表現として解釈させない）。行を消す変異は `perl -i -ne 'print unless $. == N' <ファイル>`。
3. `diff` で控えと比べ、狙いの行だけが変わったことを確かめる。
4. Step 3 のコマンドを実行し、落ちたテストの名前と、落ちた `expect`（変異 4・6 は例外）が設計書の狙いどおりかを確かめる。狙いのテストを `-t` で単独に実行しても落ちることも確かめる。`-t` に渡すパターンは次のとおり（名前が 1 文字違いのテストがあるので取り違えない）。
   - 1: `今日の履歴が無ければ、今日の記録は空の配列`
   - 2: `今日の履歴がある日に追加すると`
   - 3: `今日の履歴が無い日に追加すると`
   - 4: `今日の履歴が無い日の更新`
   - 5: `今日の履歴に無い ID の更新`
   - 6: `今日の履歴が無い日の削除`
   - 7・10: `作業名が完全に一致する記録だけ` と `作業名の集計は`
   - 8・9: `作業名の集計は`
   - 11: `前日の記録の ID を削除しても`
   - 12: `（前日の記録の ID）`（ローカルレビューで足した。括弧を付けないと「前日の記録の ID を削除しても」にも当たる）
   - 13・14: `今日の記録の既にある項目を更新すると`（PR レビューで足した）
   - 15: `今日の履歴があれば、今日の記録だけを返す`（PR レビューで足した。変異 1 の `今日の履歴が無ければ、今日の記録は空の配列` と 1 文字違い）
5. 控えから書き戻し、`cmp` で一致を確かめる。

全部終わったら Step 3 をもう一度実行し、11 件の PASS を確かめる（実装時点。ローカルレビューの後は 12 件、PR レビューの後は 14 件）。結果は変異ごとに、変わったファイルと行番号、落ちたテスト、落ちた理由の表にして、このプランの末尾の「実装の結果」に書く。

- [x] **Step 6: 書式と検証を通す**

Run: `npx prettier --write src/features/work-tracker/__tests__/storage.sessions-and-stats.test.ts && npm run verify > /private/tmp/claude-501/s/323146816349/scratchpad/impl46/verify.txt 2>&1; echo "exit=$?"`
Expected: `exit=0`。`git status --short` で、変わったのはテストファイルと設計書・このプランだけ。コミットはしない（`/commit-ja` で行う）。

## 実装の結果

（実装時点の記録。）

### 件数

- `storage.sessions-and-stats.test.ts` は 11 件 PASS（既存の 2 件と、足した 9 件。`it.each` の 2 件と `it` 7 件）。
- Step 1・2 のコードはプランのものをそのまま使った。prettier を掛けても変わらなかった。

### カバレッジ（このファイルだけを実行）

| ファイル           | 文   | 分岐   | 関数 | 行   | 未実行 |
| ------------------ | ---- | ------ | ---- | ---- | ------ |
| storageSessions.ts | 100% | 100%   | 100% | 100% | なし   |
| storageStats.ts    | 100% | 83.33% | 100% | 100% | 9 行目 |

`storageStats.ts` で 0 の分岐は 9 行目（範囲外の `getTemplateStats` の `duration || 0`）だけで、15〜19 行目は実行された。

### 変異

変異を入れる前に、元のコードで 11 件が通ることを確かめた。どの変異も `diff` で狙いの 1 行だけが変わり、書き戻した後は `cmp` で控えと一致した。ファイル全体の実行では、どの変異でも落ちたのは表のテストだけだった。

| 変異 | ファイルと行番号      | 落ちたテスト                                               | 落ちた理由                                                                                                | -t 単独の結果 |
| ---- | --------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------- |
| 1    | storageSessions.ts 7  | 今日の履歴が無ければ、今日の記録は空の配列                 | `toEqual([])` に `undefined` が返った                                                                     | 1 件失敗      |
| 2    | storageSessions.ts 13 | 今日の履歴がある日に追加すると、元の記録の後ろに足す       | 保存した今日の配列から元の記録が消え、`toHaveBeenLastCalledWith` が合わない                               | 1 件失敗      |
| 3    | storageSessions.ts 15 | 今日の履歴が無い日に追加すると、今日の配列を作り…          | 保存した履歴から `2026-02-11` が消え、`toHaveBeenLastCalledWith` が合わない                               | 1 件失敗      |
| 4    | storageSessions.ts 24 | 今日の履歴が無い日の更新は、例外を投げず保存もしない       | `not.toThrow()` で失敗（`findIndex` を `undefined` から読む TypeError）                                   | 1 件失敗      |
| 5    | storageSessions.ts 26 | 今日の履歴に無い ID の更新は保存しない                     | `not.toHaveBeenCalled()` で失敗（保存が 1 回呼ばれた）                                                    | 1 件失敗      |
| 6    | storageSessions.ts 34 | 今日の履歴が無い日の削除は、例外を投げず保存もしない       | `not.toThrow()` で失敗（`filter` を `undefined` から読む TypeError）                                      | 1 件失敗      |
| 7    | storageSessions.ts 55 | 作業名が完全に一致する記録だけ…、作業名の集計は…           | 「設計レビュー」「基本設計」の 2 件が増えて `toEqual` が合わず、集計に渡る配列も `[90, 0, 60]` と合わない | 各 1 件失敗   |
| 8    | storageStats.ts 16    | 作業名の集計は、一致する記録の所要時間を新しい順に渡し…    | 所要時間の無い記録が `1` になり、`toHaveBeenCalledWith([90, 0, 60])` が合わない                           | 1 件失敗      |
| 9    | storageStats.ts 15    | 作業名の集計は、一致する記録の所要時間を新しい順に渡し…    | テンプレート ID での絞り込みになり、`toHaveBeenCalledWith([90, 0, 60])` が合わない                        | 1 件失敗      |
| 10   | storageSessions.ts 43 | 作業名が完全に一致する記録だけ…、作業名の集計は…           | 並びが古い順のままになり、`toEqual(["c", "b", "a"])` と `toHaveBeenCalledWith([90, 0, 60])` が合わない    | 各 1 件失敗   |
| 11   | storageSessions.ts 35 | 前日の記録の ID を削除しても、前日の記録は残る（今の仕様） | 前日の記録が消え、`toHaveBeenLastCalledWith` が合わない                                                   | 1 件失敗      |

全部の変異の後、本番の 2 ファイルは控えと `cmp` で一致し、`git diff` は空だった。もう一度実行して 11 件が通った。

### verify

`npm run verify` は exit=0。Jest は 1363 スイート、7423 件がすべて通った。

## 実装の後に変わった点

- SRP の確認の第 1 周で、1 つの `describe` に今日の履歴の読み書きの境界と、作業名での絞り込み・集計の 2 つの変更理由が入っていると分かった。外側の `describe` と `beforeEach`・`session` はそのままにし、中を `describe("今日の履歴の読み書き")`（7 件）と `describe("作業名での絞り込みと集計")`（2 件）に分けた。`yesterdaySession`・`todaySession` と `historyByWorkName`（第 2 周で `historyWithSimilarWorkNames` に改名）はそれぞれ使う側へ移し、「今日の履歴が無ければ、今日の記録は空の配列」は前者へ移した。テストの本文は変えていない。上の Step 2 のコードは実装時点のもの。分けた後も 11 件の PASS、tsc・eslint の通過、変異 11 種がそれぞれ同じ件数だけ落ちること、本番の 2 ファイルの `git diff` が空であることを確かめた。Step 5 の `-t` のパターンは部分一致なので、そのまま使える。
- SRP の確認の第 2 周で、外側の `describe` の名前が作業名の集計（`storageStats.ts`）と絞り込みを言い当てていないこと、`historyByWorkName` が作業名をキーにした履歴と読めることが分かった。外側を `describe("work-tracker storage sessions/stats の境界と絞り込み")` に、helper を `historyWithSimilarWorkNames` に改名した（上の Step 2 のコードは実装時点の名前のまま）。
- ローカルレビューの第 1 周で、無い ID の更新のケースがどの日にも無い ID（`missing`）しか渡しておらず、更新を全部の日に掛ける誤りを見逃すと分かった。ケースを `it.each` にし、履歴に前日と今日の両方を持たせて、どの日にも無い ID と前日の記録の ID の 2 行で確かめるようにした（設計書の変異 12）。直す前は変異 12 で 11 件すべてが通り、直した後は「前日の記録の ID」の 1 件だけが落ちることを確かめた。テストは 12 件になった。
- ローカルレビューの第 2 周の後、12 件のテストに対して変異 1〜11 を入れ直した。どれも狙ったテストで落ち、落ちた件数は変異 5・7・10 が 2 件、それ以外が 1 件だった。変異 5 は、ケース 4 の 2 行とも今日の配列に無い ID を渡すので、2 件とも落ちるようになった（上の表の「1 件」は実装時点の値。`-t` のパターン `今日の履歴に無い ID の更新` も 2 件に当たる）。書き戻した後、本番の 2 ファイルの `git diff` は空だった。
- PR レビューの第 1 周で、更新が成功する経路（他の日を残す・既にある項目を上書きする）と、今日の配列があるときに今日の記録だけを返すことを確かめていないと分かった。設計書のケース 9・10 と変異 13〜15 を足した。直す前は変異 13〜15 のどれでも 12 件すべてが通り（PR の判定のサブエージェントが確かめた）、ケースを足した後は、それぞれ狙ったケースの 1 件だけが落ちた（`-t` で単独に実行しても落ちた）。書き戻した後、`git diff` は空だった。テストは 14 件になった。
- PR レビューの第 2 周で、ケース 9 を更新のほかのケース（「今日の履歴に無い ID の更新」の `it.each`）の直後へ移した（テストの本文は変えていない）。移した後、14 件のテストに対して変異 1〜15 を 1 つずつ入れ直した。どれも狙ったテストだけが落ち、落ちた件数は変異 5・7・10 が 2 件、それ以外が 1 件だった。上の `-t` のパターンで単独に実行しても、それぞれ狙ったテストが落ちた。書き戻した後、本番の 2 ファイルの `git diff` は空だった。
