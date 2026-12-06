# 単純コレクションの対象以外の要素のテスト 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `createSimpleCollection` の `update`・`remove` が、3 要素の配列で対象以外の要素の値と順序を変えず、入力の配列も書き換えないことをテストで固定する。

**Architecture:** 既存の `operations/todoCategoryOperations.test.ts` に describe を 1 つ足すだけで、本番のコードは変えない。3 要素の固定データは、値の順と配列の順が一致しないように作る。

**Tech Stack:** Jest 30（ts-jest）

**設計書:** `docs/superpowers/specs/2026-12-06-simple-collection-others-design.md`

**注意する知見:** L-015・L-170・L-175・L-180・L-460・L-589・L-616（設計書の「注意する知見」）

## ファイル

- 変更: `firebase-functions/src/agentApi/__tests__/operations/todoCategoryOperations.test.ts`（末尾に describe を足す）
- 本番のコードは変えない。

## Task 1: 3 要素のテストを足す

**Files:**

- Modify: `firebase-functions/src/agentApi/__tests__/operations/todoCategoryOperations.test.ts`

- [x] **Step 1: ファイルの末尾（最後の `});` の後）に describe を足す**

固定データの値は、配列の順（A, B, C）が `id`・`name`・`createdAt`・`color` のどの昇順・降順とも一致しないように選んである。

- `id`: `-3`・`-1`・`-2`
- `name`: 買い物（U+8CB7）・仕事（U+4ED5）・趣味（U+8DA3）
- `createdAt`: 1 月 2 日・1 月 3 日・1 月 1 日
- `color`: `bg-red-50`・`bg-yellow-50`・`bg-orange-50`（文字列の順でも、`TODO_BG_COLORS` の並びの順でも単調でない）

```ts
describe("todoCategoryOperations（複数要素の配列）", () => {
  // 値の順と配列の順が一致しないようにしている（並べ替えて返す誤りを結果に出すため）
  const a = {
    id: "todo-category-3",
    name: "買い物",
    color: "bg-red-50" as const,
    createdAt: "2026-01-02T00:00:00.000Z",
  };
  const b = {
    id: "todo-category-1",
    name: "仕事",
    color: "bg-yellow-50" as const,
    createdAt: "2026-01-03T00:00:00.000Z",
  };
  const c = {
    id: "todo-category-2",
    name: "趣味",
    color: "bg-orange-50" as const,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
  /** テストごとに新しい配列を作る（入力の書き換えを、ほかのテストへ漏らさない） */
  const threeItems = () => [{ ...a }, { ...b }, { ...c }];

  it("update は対象だけを変え、ほかの要素の値と順序はそのまま", () => {
    const outcome = todoCategoryOperations.update(
      context({
        data: { todoCategories: threeItems() },
        id: b.id,
        body: { name: "家事" },
      }),
    );

    const updated = { ...b, name: "家事" };
    expect(outcome).toEqual({
      status: 200,
      body: { category: updated },
      changes: { todoCategories: [a, updated, c] },
    });
  });

  it("update で color: null にすると、対象の色だけが消え、ほかの要素の色は残る", () => {
    const outcome = todoCategoryOperations.update(
      context({
        data: { todoCategories: threeItems() },
        id: b.id,
        body: { color: null },
      }),
    );

    // 未使用の変数を作らないよう、color 以外のキーを明示して組み立てる（lint の no-unused-vars）
    const withoutColor = { id: b.id, name: b.name, createdAt: b.createdAt };
    expect(outcome.changes).toEqual({
      todoCategories: [a, withoutColor, c],
    });
  });

  it("remove は対象だけを消し、残りの順序はそのまま", () => {
    const outcome = todoCategoryOperations.remove(
      context({ data: { todoCategories: threeItems() }, id: b.id }),
    );

    expect(outcome).toEqual({
      status: 200,
      body: { deleted: b.id },
      changes: { todoCategories: [a, c] },
    });
  });

  it.each([
    [
      "update",
      (items: ReturnType<typeof threeItems>) =>
        todoCategoryOperations.update(
          context({
            data: { todoCategories: items },
            id: b.id,
            body: { name: "家事", color: null },
          }),
        ),
    ],
    [
      "remove",
      (items: ReturnType<typeof threeItems>) =>
        todoCategoryOperations.remove(
          context({ data: { todoCategories: items }, id: b.id }),
        ),
    ],
  ])("%s は渡した配列とその要素を書き換えない", (_name, run) => {
    const items = threeItems();
    // 渡す配列と同じ参照と比べると自己比較になるので、呼ぶ前の複製と比べる
    const before = structuredClone(items);

    run(items);

    expect(items).toEqual(before);
  });
});
```

`_name` は `run` より前の引数なので、`@typescript-eslint/no-unused-vars` の既定（`args: "after-used"`）では警告にならない。

- [x] **Step 2: 実行して通ることと、分岐のカバレッジを確かめる**

Run: `TZ=Asia/Tokyo npx jest firebase-functions/src/agentApi/__tests__/operations/todoCategoryOperations.test.ts --coverage --collectCoverageFrom='firebase-functions/src/agentApi/operations/simpleCollection.ts'`
Expected: 全件 PASS。`simpleCollection.ts` の分岐が 100%（61 行目の両方の分岐が実行される）。

- [x] **Step 3: Prettier と lint**

Run: `npx prettier --write firebase-functions/src/agentApi/__tests__/operations/todoCategoryOperations.test.ts && npx eslint --max-warnings 0 firebase-functions/src/agentApi/__tests__/operations/todoCategoryOperations.test.ts && npx tsc -p firebase-functions --noEmit`
Expected: エラーも警告も無い。

## Task 2: 変異の確認と全体の検証

**Files:**

- 一時的に変更して元に戻す: `firebase-functions/src/agentApi/operations/simpleCollection.ts`

- [x] **Step 1: 変異ごとに、狙ったテストが落ちることを確かめる**

作業ツリーで `git checkout`・`git stash` は使わない。最初に `simpleCollection.ts` を scratch の一時ディレクトリへ控える。変異ごとに、次の順で進める。

1. 元の実装で、テストファイル全体が通ることを確かめる。
2. 変更を 1 つ入れ、`diff` で当たったことを確かめる。
3. テストファイル全体と、狙った it を `-t "<テスト名>"` で単独に実行した場合の両方で FAIL することを確かめる。`-t` には表の「落ちるはずの it」の文字列（it 名の接頭辞。省略記号を付けない）をそのまま渡す。Jest は一致する it が無いと全件 skipped で終了コード 0 になるので、出力の `Tests:` の行で、狙った件数が failed になり、残りが skipped であること（0 件の実行ではないこと）を確かめる。
4. 失敗のメッセージで、狙った it の狙った `expect` で落ちたこと（型エラーや準備の失敗ではないこと）を確かめる。
5. 控えから書き戻し、`cmp` で一致を確かめる。

| #   | 変異                                                                                                                 | 落ちるはずの it                                                                    |
| --- | -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 1   | `items.map((item) => (item.id === id ? updated : item))` の対象でない側を `updated` にする                           | `update は対象だけを変え`                                                          |
| 2   | `items.map(...)` を `[updated]` にする                                                                               | `update は対象だけを変え`                                                          |
| 3   | `filter` の条件を `item.id !== id` から `item.id === id` にする                                                      | `remove は対象だけを消し`                                                          |
| 4   | update の結果を `[...items.filter((item) => item.id !== id), updated]` にする（対象を末尾へ）                        | `update は対象だけを変え`                                                          |
| 5   | update・remove の結果を `[...].sort((x, y) => x.id.localeCompare(y.id))` で並べ替えて返す                            | `update は対象だけを変え` と `remove は対象だけを消し`（`-t` は 2 回に分けて実行） |
| 6   | `const updated: Item = { ...existing, ...patch };` を `const updated: Item = Object.assign(existing, patch);` にする | `update は渡した配列とその要素を書き換えない`                                      |
| 7   | remove で `items.splice(items.findIndex((item) => item.id === id), 1);` を実行してから `items` を返す                | `remove は渡した配列とその要素を書き換えない`                                      |

変異 6・7 は `changes` の比較では落ちず、「書き換えない」の検査の行でだけ落ちることを確かめる。

Expected: 7 つとも狙った it で FAIL。通ってしまう変異があれば、テストを直してから次へ進む。最後に `git status` で本番のファイルに変更が残っていないことを確かめる。

- [x] **Step 2: 全体の検証**

Run: `npm run verify:fast`
Expected: すべて成功。

## 実装の後に変わった点

Task 1 のコード例は実装の前の形のまま残している。今の形はテストファイルを正とする。

- ローカルレビュー第 1 周で、`color: null` のケースの比較を `toStrictEqual` にし、理由のコメントを足した（`toEqual` は `color: undefined` が残ることとキーが無いことを区別しない）。`changes` 側だけ `color: undefined` を残す変異で落ちることを確かめた。
- 単一責任の確認の第 2 周で、固定データのコメントに、どの値の順か（`id`・`name`・`createdAt`・`color`）を書いた。
- ローカルレビュー第 2 周で、「書き換えない」の `update` に `name` と `color: null` を一緒に渡す理由のコメントを足した。
