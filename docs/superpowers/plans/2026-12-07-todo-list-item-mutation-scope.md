# Todo リストの項目操作の対象外のリストと、並び替えを拒む条件のテスト 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Todo リストの項目操作（追加・切り替え・削除・タイトルの更新・インデントの上げ下げ・並び替え）で対象外のリストが同じ参照のまま返ることと、並び替えが範囲外・同じ位置・自分の子の範囲への移動を拒むことを、`helpers.test.ts` のテストで固定する。

**Architecture:** 本番のコードは変えない。テストは `src/features/todo-lists/__tests__/helpers.test.ts` の、同じ関数の既存のテストの直後に足す。並び替えを拒む条件は、入れ子の `describe` にまとめる。足すテストは今の振る舞いを固定するもので、足した時点で通るのが正しい。検知力は、各テストが狙いの変異で落ちることで確かめる（Task 4）。

**Tech Stack:** TypeScript、Jest 30（jsdom）

設計書: `docs/superpowers/specs/2026-12-07-todo-list-item-mutation-scope-design.md`

## ファイル

- 変更: `src/features/todo-lists/__tests__/helpers.test.ts`（import に `updateItemTitleInList` を足し、共通の部品 2 つと `it` 15 件を足す。26 件 → 41 件）

scratch の置き場所: `/private/tmp/claude-501/s/323146816349/scratchpad/impl48`

気をつける知見: L-541・L-457・L-059・L-065（優先度 A）、L-168・L-175・L-616・L-203（設計書の「関係する知見」）。

このプランのコードは、2026-12-07 に `helpers.test.ts` へ一時的に入れて、41 件すべてが通り、prettier・eslint・tsc で問題が無いことを確かめた（プランのレビュー第 2 周の反映でケース 15 と切り替えのテスト名を直した後にも入れ直して確かめた。確かめた後は元に戻し、`git diff --stat` が空であることを確かめた）。

---

### Task 1: 共通の部品と、内容の操作（追加・切り替え・削除・タイトルの更新）の対象外のリストのテストを足す

**Files:**

- Modify: `src/features/todo-lists/__tests__/helpers.test.ts`

- [x] **Step 1: import に `updateItemTitleInList` を足す**

`from "../helpers"` の import を次にする（`toggleItemInList` と `updateListAddItemPosition` の間）。

```ts
import {
  addItemToList,
  deleteItemFromList,
  indentItemInList,
  outdentItemInList,
  reorderItemsInList,
  toggleItemInList,
  updateItemTitleInList,
  updateListAddItemPosition,
  updateListHideCompleted,
} from "../helpers";
```

- [x] **Step 2: `createItem` の定義の直後（`describe("todo list helpers"` の前）に共通の部品を足す**

```ts
/** 対象外のリストのテストで使う項目。対象のリストと同じ id を持ち、indent は上げ下げどちらでも変わる 1 にする。 */
const createScopeItems = (): TodoListItem[] => [
  createItem({ id: "item-1", indent: 1 }),
  createItem({ id: "item-2", indent: 1 }),
];

/** 対象外のリスト。呼び出しごとに作り直し、結果が作った直後の内容と等しいかの比較にも使う。 */
const createOtherList = (): TodoList =>
  createList({ id: "list-2", items: createScopeItems() });
```

- [x] **Step 3: 「addItemPosition が 'first' でも insertAfterIndex が有効なら指定位置に挿入される」の直後に足す**

```ts
it("addItemToList は対象のリストだけに追加し、対象外のリストは同じ参照のまま返す", () => {
  const otherList = createOtherList();
  const newItem = createItem({ id: "new", title: "New" });

  const result = addItemToList(
    [createList({ items: createScopeItems() }), otherList],
    "list-1",
    newItem,
  );

  expect(result[0].items.map((i) => i.id)).toEqual(["item-1", "item-2", "new"]);
  expect(result[0].updatedAt).toBe("2026-03-07T12:00:00.000Z");
  expect(result[1]).toBe(otherList);
  expect(result[1]).toEqual(createOtherList());
});
```

- [x] **Step 4: 「指定アイテムの完了状態を切り替える」の直後に足す**

```ts
it("toggleItemInList は対象のリストの指定した項目だけを切り替え、対象外のリストは同じ参照のまま返す", () => {
  const otherList = createOtherList();

  const result = toggleItemInList(
    [createList({ items: createScopeItems() }), otherList],
    "list-1",
    "item-1",
  );

  // 操作した項目だけが完了になり、同じリストのほかの項目は変わらない
  expect(result[0].items.map((item) => item.isCompleted)).toEqual([
    true,
    false,
  ]);
  expect(result[0].updatedAt).toBe("2026-03-07T12:00:00.000Z");
  expect(result[1]).toBe(otherList);
  expect(result[1]).toEqual(createOtherList());
});
```

- [x] **Step 5: 「指定アイテムを削除する」の直後に、削除とタイトルの更新の 2 件を足す**

`updateItemTitleInList` は `helpers.test.ts` に既存のテストが無いので、内容の操作の並びの最後として削除の直後に置く（設計書の決めたこと 9）。

```ts
it("deleteItemFromList は対象のリストだけから削除し、対象外のリストは同じ参照のまま返す", () => {
  const otherList = createOtherList();

  const result = deleteItemFromList(
    [createList({ items: createScopeItems() }), otherList],
    "list-1",
    "item-1",
  );

  expect(result[0].items.map((i) => i.id)).toEqual(["item-2"]);
  expect(result[0].updatedAt).toBe("2026-03-07T12:00:00.000Z");
  expect(result[1]).toBe(otherList);
  expect(result[1]).toEqual(createOtherList());
});

it("updateItemTitleInList は対象のリストだけを変更し、対象外のリストは同じ参照のまま返す", () => {
  const otherList = createOtherList();

  const result = updateItemTitleInList(
    [createList({ items: createScopeItems() }), otherList],
    "list-1",
    "item-1",
    "Renamed",
  );

  expect(result[0].items.map((i) => i.title)).toEqual(["Renamed", "Task"]);
  expect(result[0].updatedAt).toBe("2026-03-07T12:00:00.000Z");
  expect(result[1]).toBe(otherList);
  expect(result[1]).toEqual(createOtherList());
});
```

- [x] **Step 6: 実行する**

Run: `npx jest src/features/todo-lists/__tests__/helpers.test.ts`
Expected: 30 件 PASS（既存 26 件と足した 4 件）。

### Task 2: インデントの上げ下げの対象外のリストのテストを足す

**Files:**

- Modify: `src/features/todo-lists/__tests__/helpers.test.ts`

- [x] **Step 1: 「インデントは 0-3 の範囲に収まる」の直後に足す**

```ts
it("indentItemInList は対象のリストだけを変更し、対象外のリストは同じ参照のまま返す", () => {
  const otherList = createOtherList();

  const result = indentItemInList(
    [createList({ items: createScopeItems() }), otherList],
    "list-1",
    "item-1",
  );

  expect(result[0].items.map((i) => i.indent)).toEqual([2, 1]);
  expect(result[0].updatedAt).toBe("2026-03-07T12:00:00.000Z");
  expect(result[1]).toBe(otherList);
  expect(result[1]).toEqual(createOtherList());
});

it("outdentItemInList は対象のリストだけを変更し、対象外のリストは同じ参照のまま返す", () => {
  const otherList = createOtherList();

  const result = outdentItemInList(
    [createList({ items: createScopeItems() }), otherList],
    "list-1",
    "item-1",
  );

  expect(result[0].items.map((i) => i.indent)).toEqual([0, 1]);
  expect(result[0].updatedAt).toBe("2026-03-07T12:00:00.000Z");
  expect(result[1]).toBe(otherList);
  expect(result[1]).toEqual(createOtherList());
});
```

- [x] **Step 2: 実行する**

Run: `npx jest src/features/todo-lists/__tests__/helpers.test.ts`
Expected: 32 件 PASS。

### Task 3: 並び替えの対象外のリストと、移動を拒む条件の境界のテストを足す

**Files:**

- Modify: `src/features/todo-lists/__tests__/helpers.test.ts`

- [x] **Step 1: 「子アイテムを並び替えるとその子孫も一緒に移動する」の直後（`describe("移動先アンカーに子孫がいる場合の並び替え（データ破損の防止）"` の前）に足す**

```ts
describe("reorderItemsInList の対象外のリストと、移動を拒む条件の境界", () => {
  const createFlatList = (): TodoList =>
    createList({
      items: [
        createItem({ id: "a", title: "A" }),
        createItem({ id: "b", title: "B" }),
        createItem({ id: "c", title: "C" }),
      ],
    });

  const reorderIds = (list: TodoList, fromIndex: number, toIndex: number) =>
    reorderItemsInList([list], "list-1", fromIndex, toIndex)[0].items.map(
      (i) => i.id,
    );

  it("対象のリストだけを並び替え、対象外のリストは同じ参照のまま返す", () => {
    const otherList = createOtherList();

    const result = reorderItemsInList(
      [createList({ items: createScopeItems() }), otherList],
      "list-1",
      0,
      1,
    );

    expect(result[0].items.map((i) => i.id)).toEqual(["item-2", "item-1"]);
    expect(result[0].updatedAt).toBe("2026-03-07T12:00:00.000Z");
    expect(result[1]).toBe(otherList);
    expect(result[1]).toEqual(createOtherList());
  });

  it("fromIndex が -1 なら元のリストを返し、0 なら移動する", () => {
    const list = createFlatList();

    expect(reorderItemsInList([list], "list-1", -1, 1)[0]).toBe(list);
    expect(reorderIds(list, 0, 1)).toEqual(["b", "a", "c"]);
  });

  it("toIndex が -1 なら元のリストを返し、0 なら移動する", () => {
    const list = createFlatList();

    expect(reorderItemsInList([list], "list-1", 0, -1)[0]).toBe(list);
    expect(reorderIds(list, 1, 0)).toEqual(["b", "a", "c"]);
  });

  it("fromIndex が length なら元のリストを返し、length - 1 なら移動する", () => {
    const list = createFlatList();

    expect(reorderItemsInList([list], "list-1", 3, 0)[0]).toBe(list);
    expect(reorderIds(list, 2, 0)).toEqual(["c", "a", "b"]);
  });

  it("toIndex が length なら元のリストを返し、length - 1 なら移動する", () => {
    const list = createFlatList();

    expect(reorderItemsInList([list], "list-1", 0, 3)[0]).toBe(list);
    expect(reorderIds(list, 0, 2)).toEqual(["b", "c", "a"]);
  });

  it("fromIndex と toIndex が同じなら元のリストを返す", () => {
    const list = createFlatList();

    expect(reorderItemsInList([list], "list-1", 1, 1)[0]).toBe(list);
  });

  describe("親 P（子 C1・C2）を移動するとき", () => {
    const createParentList = (): TodoList =>
      createList({
        items: [
          createItem({ id: "P", title: "P" }),
          createItem({ id: "C1", title: "C1", indent: 1 }),
          createItem({ id: "C2", title: "C2", indent: 1 }),
          createItem({ id: "S", title: "S" }),
        ],
      });

    it("自分の子 C1・C2 の位置へは移動せず元のリストを返す", () => {
      const list = createParentList();

      expect(reorderItemsInList([list], "list-1", 0, 1)[0]).toBe(list);
      expect(reorderItemsInList([list], "list-1", 0, 2)[0]).toBe(list);
    });

    it("ブロックの直後の位置へは子と一緒に移動する", () => {
      expect(reorderIds(createParentList(), 0, 3)).toEqual([
        "S",
        "P",
        "C1",
        "C2",
      ]);
    });

    it("後ろから前への移動（C2 → C1 の位置）は、自分の子の範囲の判定に当たらず移動する", () => {
      expect(reorderIds(createParentList(), 2, 1)).toEqual([
        "P",
        "C2",
        "C1",
        "S",
      ]);
    });
  });
});
```

- [x] **Step 2: 実行する**

Run: `npx jest src/features/todo-lists/__tests__/helpers.test.ts`
Expected: 41 件 PASS。

- [x] **Step 3: 書式と静的な検査**

Run: `npx prettier --write src/features/todo-lists/__tests__/helpers.test.ts && npx eslint src/features/todo-lists/__tests__/helpers.test.ts && npx jest src/features/todo-lists/__tests__/helpers.test.ts`
Expected: eslint は問題なし、41 件 PASS。このプランのコードは、prettier が文書の中の字下げを外した形で載っている。`describe` の中へ入れた後に prettier で字下げを直す（下書きでは、プランのコードを入れて prettier をかけた結果が、確かめたテストと空行の位置を除いて一致した）。

### Task 4: カバレッジと変異と検証

- [x] **Step 1: カバレッジ**

Run: `npx jest src/features/todo-lists/__tests__/helpers.test.ts --coverage --collectCoverageFrom='src/features/todo-lists/todoListItem*Mutations.ts'`
Expected: `todoListItemContentMutations.ts`・`todoListItemStructureMutations.ts` とも、文・分岐・関数・行が 100%。

Run: `npx jest src/features/todo-lists --coverage --collectCoverageFrom='src/features/todo-lists/todoListItem*Mutations.ts'`
Expected: 219 スイート・1369 件 PASS。2 ファイルとも 100%（変更前は Content の 24・62・101 行目と、Structure の 24・46・68・75 行目の分岐が未実行だった）。

- [x] **Step 2: 変異 1〜31**

1. `mkdir -p /private/tmp/claude-501/s/323146816349/scratchpad/impl48 && cp src/features/todo-lists/todoListItemContentMutations.ts src/features/todo-lists/todoListItemStructureMutations.ts /private/tmp/claude-501/s/323146816349/scratchpad/impl48/` で控えを取る。元のコードで `helpers.test.ts` が 41 件すべて通ることを確かめておく。
2. 設計書の「変異の一覧」の変異を 1 つずつ入れる。C は `src/features/todo-lists/todoListItemContentMutations.ts`、S は `src/features/todo-lists/todoListItemStructureMutations.ts`。`git checkout`・`git stash` は使わない。`\Q…\E` で `(`・`)`・`|` を正規表現として解釈させない。元と変異は環境変数で渡し、シェルの引用の崩れを避ける。

   ```sh
   FROM='list.id === listId' TO='true' perl -i -pe 's/\Q$ENV{FROM}\E/$ENV{TO}/ if $. == 52' src/features/todo-lists/todoListItemContentMutations.ts
   ```

3. `diff /private/tmp/claude-501/s/323146816349/scratchpad/impl48/<ファイル名> <ファイル>` で、狙いの 1 行だけが変わったことを確かめる。
4. `npx jest src/features/todo-lists/__tests__/helpers.test.ts` で、落ちた件数が設計書の「全体」と同じであること、狙いのケースが落ちたこと、失敗のメッセージが狙いの `expect` で、受け取った値が下の「変異ごとの落ちる expect と受け取った値」の表と同じであることを確かめる。
5. `npx jest src/features/todo-lists/__tests__/helpers.test.ts -t '<パターン>'` で、`Tests: 1 failed, 40 skipped, 41 total` になることを確かめる（パターンが狙いのテストの 1 件だけに当たり、それが落ちる）。パターンは次のとおり。
   - 変異 1・2: `addItemToList は対象のリストだけに追加し`
   - 変異 3・4・31: `toggleItemInList は対象のリストの指定した項目だけを切り替え`
   - 変異 5・6: `deleteItemFromList は対象のリストだけから削除し`
   - 変異 7・8: `updateItemTitleInList は対象のリストだけを変更し`
   - 変異 9・10: `indentItemInList は対象のリストだけを変更し`（`outdentItemInList は…` には当たらない）
   - 変異 11・12: `outdentItemInList は対象のリストだけを変更し`
   - 変異 13・14: `対象のリストだけを並び替え`
   - 変異 15〜17: `fromIndex が -1 なら`
   - 変異 18〜20: `toIndex が -1 なら`
   - 変異 21〜23: `fromIndex が length なら`
   - 変異 24〜26: `toIndex が length なら`
   - 変異 27: `ブロックの直後の位置へは子と一緒に移動する`
   - 変異 28・29: `自分の子 C1・C2 の位置へは移動せず`
   - 変異 30: `後ろから前への移動`

   どのパターンも、変異を入れない状態で `Tests: 40 skipped, 1 passed, 41 total` になり、1 件だけに当たることを確かめた（2026-12-07）。

6. `cp` で控えから書き戻し、`cmp` で一致することを確かめる。

変異ごとの落ちる expect と受け取った値は次のとおり（2026-12-07 にプランの全コードを入れて実測した）。行番号はテストを足すとずれるので、狙いのテストの中の「どの expect か」で書く。「最初の expect」は対象のリスト（`result[0]`）の欄の比較、`toBe(otherList)` は対象外のリストの参照の比較、`toBe(list)` は拒む値の参照の比較、「動く値」は `reorderIds` の ID の並びの比較である。`-t` 単独で実行しても、同じ expect が同じ値で落ちる。

| 変異   | 狙いのテストで落ちる expect                         | 受け取った値                                                          |
| ------ | --------------------------------------------------- | --------------------------------------------------------------------- |
| 1      | 最初の expect（ID の並び `[item-1, item-2, new]`）  | `[item-1, item-2]`（対象のリストに追加されない）                      |
| 2      | `toBe(otherList)`                                   | list-2 に `new` が足され、`updatedAt` が偽の時刻                      |
| 3      | 最初の expect（完了状態 `[true, false]`）           | `[false, false]`（対象のリストが変わらない）                          |
| 4      | `toBe(otherList)`                                   | list-2 の `item-1` が完了になり、`updatedAt` が偽の時刻               |
| 5      | 最初の expect（ID の並び `[item-2]`）               | `[item-1, item-2]`                                                    |
| 6      | `toBe(otherList)`                                   | list-2 から `item-1` が消え、`updatedAt` が偽の時刻                   |
| 7      | 最初の expect（タイトル `[Renamed, Task]`）         | `[Task, Task]`                                                        |
| 8      | `toBe(otherList)`                                   | list-2 の `item-1` のタイトルが `Renamed`、`updatedAt` が偽の時刻     |
| 9      | 最初の expect（インデント `[2, 1]`）                | `[1, 1]`                                                              |
| 10     | `toBe(otherList)`                                   | list-2 の `item-1` のインデントが 2、`updatedAt` が偽の時刻           |
| 11     | 最初の expect（インデント `[0, 1]`）                | `[1, 1]`                                                              |
| 12     | `toBe(otherList)`                                   | list-2 の `item-1` のインデントが 0、`updatedAt` が偽の時刻           |
| 13     | 最初の expect（ID の並び `[item-2, item-1]`）       | `[item-1, item-2]`                                                    |
| 14     | `toBe(otherList)`                                   | list-2 が `[item-2, item-1]` に並び、`updatedAt` が偽の時刻           |
| 15・16 | 拒む値の `toBe(list)`（from -1）                    | 並びは `[a, b, c]` のままで、`updatedAt` だけが偽の時刻の新しいリスト |
| 17     | 動く値（0 → 1 が `[b, a, c]`）                      | `[a, b, c]`                                                           |
| 18・19 | 拒む値の `toBe(list)`（to -1）                      | `[b, a, c]` に並んだ新しいリスト                                      |
| 20     | 動く値（1 → 0 が `[b, a, c]`）                      | `[a, b, c]`                                                           |
| 21・22 | 拒む値の `toBe(list)`（from 3）                     | 並びは `[a, b, c]` のままで、`updatedAt` だけが偽の時刻の新しいリスト |
| 23     | 動く値（2 → 0 が `[c, a, b]`）                      | `[a, b, c]`                                                           |
| 24・25 | 拒む値の `toBe(list)`（to 3）                       | `[b, c, a]` に並んだ新しいリスト                                      |
| 26     | 動く値（0 → 2 が `[b, c, a]`）                      | `[a, b, c]`                                                           |
| 27     | 動く値（0 → 3 が `[S, P, C1, C2]`）                 | `[P, C1, C2, S]`                                                      |
| 28     | 拒む値の 2 つ目の `toBe(list)`（0 → 2）             | 並びは元のままで、`updatedAt` だけが偽の時刻の新しいリスト            |
| 29     | 拒む値の 1 つ目の `toBe(list)`（0 → 1）             | 並びは元のままで、`updatedAt` だけが偽の時刻の新しいリスト            |
| 30     | ケース 15 の ID の並び（2 → 1 が `[P, C2, C1, S]`） | `[P, C1, C2, S]`                                                      |
| 31     | 最初の expect（完了状態 `[true, false]`）           | `[true, true]`（同じリストの `item-2` まで完了になる）                |

- 3 と 31 は同じ expect（完了状態の `[true, false]`）で落ちる。受け取った値で見分ける（3 は `[false, false]`、31 は `[true, true]`）。
- 15 と 16、18 と 19、21 と 22、24 と 25 は、それぞれ同じ expect・同じ受け取った値で落ちる。これで期待どおりである。条件を外す変異（`false ||`）と境界を緩める変異（`< -1`・`> length`）は、境界の値（-1・length）ではどちらもその値を通すので、もともと同じ振る舞いになる。
- 20 と 30 は別のテストで落ちる（20 はケース 9、30 はケース 15）。ケース 15 は 20 では通り、ケース 9 は 30 でも落ちるが、30 の狙いはケース 15 なので `-t` で見分けられる。

変異 30（`toIndex >= fromIndex && toIndex` → `toIndex`）は、元と変異の両方に空白を含むので、環境変数で渡す（タブ区切りの表から `read` で読むと、空の欄が詰められて欄がずれる。下書きで起きた）。

等価な変異（67 行目の `fromIndex === toIndex` → `false`、75 行目の `toIndex >= fromIndex` → `toIndex > fromIndex`）は、入れても `npx jest src/features/todo-lists` が全部通ることを確かめる（設計書の決めたこと 8）。

全部終わったら、本番の 2 ファイルが控えと `cmp` で一致し、`git status --short` で本番のコードに差分が無いことを確かめる。`helpers.test.ts` をもう一度実行し、41 件 PASS を確かめる。結果は変異ごとに、ファイルと行番号、落ちたテスト（全体の件数）、落ちた `expect`、受け取った値、`-t` 単独の結果の表にして、このプランの末尾の「実装の結果」に書く。

- [x] **Step 3: 検証**

Run: `npm run verify > /private/tmp/claude-501/s/323146816349/scratchpad/impl48/verify.txt 2>&1; echo "exit=$?"`
Expected: `exit=0`。`git status --short` で、変わったのは `helpers.test.ts` と設計書・このプランだけ。コミットはしない（`/commit-ja` で行う）。

## 実装の結果

（実装時点の記録。後の変更と、変更の後に確かめ直した結果は「実装の後に変わった点」を参照。）

### 件数

- Task 1 の後は 30 件、Task 2 の後は 32 件、Task 3 の後は 41 件で、すべて通った（足す前は 26 件）。
- Task 3 の Step 3 で prettier をかけ、eslint は問題なし、41 件すべてが通った。

### カバレッジ

- `helpers.test.ts` だけで、`todoListItemContentMutations.ts`・`todoListItemStructureMutations.ts` とも、文・分岐・関数・行が 100%。
- `src/features/todo-lists` 全体では 219 スイート・1369 件がすべて通り、2 ファイルとも 100%。

### 変異

31 個すべてで、`diff` で狙いの 1 行だけが変わったこと、落ちた件数が設計書の「全体」と同じであること、狙いのテストが落ちたこと、書き戻した後に控えと `cmp` で一致することを確かめた。C は `todoListItemContentMutations.ts`、S は `todoListItemStructureMutations.ts`。「-t 単独」は、プランのパターンで狙いのテストだけを実行した結果で、すべて `Tests: 1 failed, 40 skipped, 41 total` になり、全体の実行と同じ expect が同じ値で落ちた。

| 変異 | ファイル・行 | 落ちたテスト（全体の件数）                                | 落ちた expect                              | 受け取った値                                                          | -t 単独    |
| ---- | ------------ | --------------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------- | ---------- |
| 1    | C 24         | addItemToList は対象のリストだけに追加し…（7）            | 最初の expect（`[item-1, item-2, new]`）   | `[item-1, item-2]`                                                    | 1 件落ちる |
| 2    | C 24         | addItemToList は対象のリストだけに追加し…（1）            | `toBe(otherList)`                          | list-2 に `new` が足され、`updatedAt` が偽の時刻                      | 1 件落ちる |
| 3    | C 52         | toggleItemInList は対象のリストの指定した項目だけを…（2） | 最初の expect（`[true, false]`）           | `[false, false]`                                                      | 1 件落ちる |
| 4    | C 52         | toggleItemInList は対象のリストの指定した項目だけを…（1） | `toBe(otherList)`                          | list-2 の `item-1` が完了になり、`updatedAt` が偽の時刻               | 1 件落ちる |
| 5    | C 74         | deleteItemFromList は対象のリストだけから削除し…（2）     | 最初の expect（`[item-2]`）                | `[item-1, item-2]`                                                    | 1 件落ちる |
| 6    | C 74         | deleteItemFromList は対象のリストだけから削除し…（1）     | `toBe(otherList)`                          | list-2 から `item-1` が消え、`updatedAt` が偽の時刻                   | 1 件落ちる |
| 7    | C 93         | updateItemTitleInList は対象のリストだけを変更し…（1）    | 最初の expect（`[Renamed, Task]`）         | `[Task, Task]`                                                        | 1 件落ちる |
| 8    | C 93         | updateItemTitleInList は対象のリストだけを変更し…（1）    | `toBe(otherList)`                          | list-2 の `item-1` のタイトルが `Renamed`、`updatedAt` が偽の時刻     | 1 件落ちる |
| 9    | S 14         | indentItemInList は対象のリストだけを変更し…（2）         | 最初の expect（`[2, 1]`）                  | `[1, 1]`                                                              | 1 件落ちる |
| 10   | S 14         | indentItemInList は対象のリストだけを変更し…（1）         | `toBe(otherList)`                          | list-2 の `item-1` のインデントが 2、`updatedAt` が偽の時刻           | 1 件落ちる |
| 11   | S 36         | outdentItemInList は対象のリストだけを変更し…（2）        | 最初の expect（`[0, 1]`）                  | `[1, 1]`                                                              | 1 件落ちる |
| 12   | S 36         | outdentItemInList は対象のリストだけを変更し…（1）        | `toBe(otherList)`                          | list-2 の `item-1` のインデントが 0、`updatedAt` が偽の時刻           | 1 件落ちる |
| 13   | S 60         | 対象のリストだけを並び替え…（15）                         | 最初の expect（`[item-2, item-1]`）        | `[item-1, item-2]`                                                    | 1 件落ちる |
| 14   | S 60         | 対象のリストだけを並び替え…（1）                          | `toBe(otherList)`                          | list-2 が `[item-2, item-1]` に並び、`updatedAt` が偽の時刻           | 1 件落ちる |
| 15   | S 63         | fromIndex が -1 なら…（1）                                | 拒む値の `toBe(list)`（from -1）           | 並びは `[a, b, c]` のままで、`updatedAt` だけが偽の時刻の新しいリスト | 1 件落ちる |
| 16   | S 63         | fromIndex が -1 なら…（1）                                | 拒む値の `toBe(list)`（from -1）           | 並びは `[a, b, c]` のままで、`updatedAt` だけが偽の時刻の新しいリスト | 1 件落ちる |
| 17   | S 63         | fromIndex が -1 なら…（9）                                | 動く値（0 → 1 が `[b, a, c]`）             | `[a, b, c]`                                                           | 1 件落ちる |
| 18   | S 64         | toIndex が -1 なら…（1）                                  | 拒む値の `toBe(list)`（to -1）             | `[b, a, c]` に並んだ新しいリスト                                      | 1 件落ちる |
| 19   | S 64         | toIndex が -1 なら…（1）                                  | 拒む値の `toBe(list)`（to -1）             | `[b, a, c]` に並んだ新しいリスト                                      | 1 件落ちる |
| 20   | S 64         | toIndex が -1 なら…（3）                                  | 動く値（1 → 0 が `[b, a, c]`）             | `[a, b, c]`                                                           | 1 件落ちる |
| 21   | S 65         | fromIndex が length なら…（1）                            | 拒む値の `toBe(list)`（from 3）            | 並びは `[a, b, c]` のままで、`updatedAt` だけが偽の時刻の新しいリスト | 1 件落ちる |
| 22   | S 65         | fromIndex が length なら…（1）                            | 拒む値の `toBe(list)`（from 3）            | 並びは `[a, b, c]` のままで、`updatedAt` だけが偽の時刻の新しいリスト | 1 件落ちる |
| 23   | S 65         | fromIndex が length なら…（2）                            | 動く値（2 → 0 が `[c, a, b]`）             | `[a, b, c]`                                                           | 1 件落ちる |
| 24   | S 66         | toIndex が length なら…（1）                              | 拒む値の `toBe(list)`（to 3）              | `[b, c, a]` に並んだ新しいリスト                                      | 1 件落ちる |
| 25   | S 66         | toIndex が length なら…（1）                              | 拒む値の `toBe(list)`（to 3）              | `[b, c, a]` に並んだ新しいリスト                                      | 1 件落ちる |
| 26   | S 66         | toIndex が length なら…（7）                              | 動く値（0 → 2 が `[b, c, a]`）             | `[a, b, c]`                                                           | 1 件落ちる |
| 27   | S 75         | ブロックの直後の位置へは子と一緒に移動する（5）           | 動く値（0 → 3 が `[S, P, C1, C2]`）        | `[P, C1, C2, S]`                                                      | 1 件落ちる |
| 28   | S 75         | 自分の子 C1・C2 の位置へは移動せず…（1）                  | 拒む値の 2 つ目の `toBe(list)`（0 → 2）    | 並びは元のままで、`updatedAt` だけが偽の時刻の新しいリスト            | 1 件落ちる |
| 29   | S 75         | 自分の子 C1・C2 の位置へは移動せず…（1）                  | 拒む値の 1 つ目の `toBe(list)`（0 → 1）    | 並びは元のままで、`updatedAt` だけが偽の時刻の新しいリスト            | 1 件落ちる |
| 30   | S 75         | 後ろから前への移動（C2 → C1 の位置）は…（5）              | ケース 15 の ID の並び（`[P, C2, C1, S]`） | `[P, C1, C2, S]`                                                      | 1 件落ちる |
| 31   | C 56         | toggleItemInList は対象のリストの指定した項目だけを…（1） | 最初の expect（`[true, false]`）           | `[true, true]`                                                        | 1 件落ちる |

- 全体の件数は、31 個すべてで設計書の「全体」の欄と同じだった。31 の「全体」の 1 件（設計書では見込み）は、実測でも 1 件だった。
- 落ちた expect と受け取った値は、31 個すべてで「変異ごとの落ちる expect と受け取った値」の表と同じだった。

### 等価な変異

- S 67 行目の `fromIndex === toIndex` → `false`: `npx jest src/features/todo-lists` で 219 スイート・1369 件がすべて通った。
- S 75 行目の `toIndex >= fromIndex` → `toIndex > fromIndex`: 同じく 219 スイート・1369 件がすべて通った。

どちらも `diff` で狙いの 1 行だけが変わったことと、書き戻した後に控えと `cmp` で一致することを確かめた。

### 後片付けと検証

- 本番の 2 ファイルは控えと `cmp` で一致し、`git diff --stat` は `helpers.test.ts` だけ（214 行の追加）だった。`helpers.test.ts` をもう一度実行し、41 件すべてが通った。
- `npm run verify` は終了コード 0。Jest は 1363 スイート・7474 件がすべて通った。1 回目で Tests: 行が出たので、再実行はしていない。

## 実装の後に変わった点

- SRP の確認の第 1 周で、入れ子の `describe("reorderItemsInList の対象外のリストと、移動を拒む条件の境界")` が 2 つの責務を「と」でつなぎ、中の対象外のリストのテストだけが入れ子の部品（`createFlatList`・`createParentList`・`reorderIds`）を使っていないと分かった。対象外のリストのテストを入れ子の外（「子アイテムを並び替えるとその子孫も一緒に移動する」の直後）へ出して名前を「reorderItemsInList は対象のリストだけを並び替え、対象外のリストは同じ参照のまま返す」にし、入れ子の名前を「reorderItemsInList が移動を拒む条件の境界」にした。上の Task 3 のコードと「実装の結果」の名前は実装時点のもの。テストの本文は変えていない。
- 移した後も `helpers.test.ts` は 41 件すべて通り、`-t "対象のリストだけを並び替え"` は新しい名前の 1 件だけに当たる。変異 13（15 件が落ちる）・14（1 件）・30（5 件）を入れ直し、件数が実装時点と同じで、`-t` 単独でも `1 failed, 40 skipped, 41 total` になることを確かめた。書き戻した後、本番の 2 ファイルは控えと一致した。
- SRP の確認の第 2 周で、`describe("親 P（子 C1・C2）を移動するとき")` の中に C2 を動かすテスト（後ろから前への移動）があり、名前と食い違うと分かった。`describe("親 P（子 C1・C2）と後ろの S のリストで自分の子の範囲を判定するとき")` に改名した。上の Task 3 のコードの名前は実装時点のもの。`-t` のパターンは it の名前の一部だけなので変わらない。
- ローカルレビューの第 2 周で、親子の describe を改名した後は it の名前の主語（親 P）が読み取れないと分かった。「自分の子 C1・C2 の位置へは移動せず元のリストを返す」を「親 P は自分の子 C1・C2 の位置へは移動せず元のリストを返す」に、「ブロックの直後の位置へは子と一緒に移動する」を「親 P はブロックの直後の位置へは子と一緒に移動する」にした。今の名前は部分文字列として残るので、変異 27〜29 の `-t` のパターンは変わらない。あわせて、切り替えのテストの `(item) => item.isCompleted` を追加したほかのテストと同じ `(i) => i.isCompleted` にし、`createScopeItems` の JSDoc を、対象のリストと対象外のリストの両方に使うことが分かる文にした。
