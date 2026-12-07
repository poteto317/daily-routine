# Todo リストの項目操作の対象外のリストと、並び替えを拒む条件のテスト 設計書

## 背景

Todo リストの項目操作は、リストの配列（`TodoList[]`）とリストの ID を受け取り、対象のリストだけを新しいオブジェクトにして返す純粋関数である。`src/features/todo-lists/helpers.ts` が、次の 2 ファイルの関数をまとめて再エクスポートしている。

- `src/features/todo-lists/todoListItemContentMutations.ts`
  - `addItemToList`（17〜41 行目）: 24 行目の `if (list.id !== listId) return list;` で対象外のリストをそのまま返す。
  - `toggleItemInList`（46〜63 行目）・`deleteItemFromList`（68〜81 行目）・`updateItemTitleInList`（86〜102 行目）: 52・74・93 行目の `list.id === listId ? {...} : list` の `: list`（62・80・101 行目）で対象外のリストをそのまま返す。
- `src/features/todo-lists/todoListItemStructureMutations.ts`
  - `indentItemInList`（8〜25 行目）・`outdentItemInList`（30〜47 行目）: 14・36 行目の三項演算子の `: list`（24・46 行目）で対象外のリストをそのまま返す。
  - `reorderItemsInList`（53〜102 行目）: 60 行目で対象外のリストを、62〜70 行目で範囲外（`fromIndex < 0`・`toIndex < 0`・`fromIndex >= length`・`toIndex >= length`）と同じ位置（`fromIndex === toIndex`）を、75〜77 行目で移動先が自分の子の範囲（`toIndex >= fromIndex && toIndex < blockEndIndex`）を拒み、元のリストをそのまま返す。`blockEndIndex` は `todoListItemBlockRange.ts` の `getItemBlockEndIndex` で求める（起点より深いインデントが続く間を子孫とみなし、ブロックの終わりの直後の位置を返す。起点が範囲外なら起点をそのまま返す）。

カード #48 は、これらの分岐が未実行で、ある操作で別のリストの項目が書き換わる・消える不具合に気づけないとしている。`helpers.test.ts` で 2 つ目のリストを使うのは `updateListAddItemPosition` と `updateListHideCompleted` だけである。

### カバレッジの実測（2026-12-07、変更前）

`npx jest src/features/todo-lists --coverage --collectCoverageFrom='src/features/todo-lists/todoListItem*Mutations.ts'`（219 スイート・1354 件）では、次の分岐が未実行だった。

| ファイル                            | 未実行の文     | 未実行の分岐（行は分岐の位置）                                                                          |
| ----------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------- |
| `todoListItemContentMutations.ts`   | なし           | 24 行目の `return list`、62・101 行目の `: list`                                                        |
| `todoListItemStructureMutations.ts` | 69〜70・76〜77 | 24・46 行目の `: list`、68 行目（62〜70 行目の `if` の `return list`）、75 行目の `if` の `return list` |

カードが挙げた行（Content の 24・62・101、Structure の 24・46・68〜70・75〜77）は、今も未実行である（Structure の 68〜70・75〜77 は、文としては 69〜70・76〜77 が未実行で、分岐は `if` の位置の 68 行目（`{`）・75 行目に出る）。

カードが挙げた行のうち、Structure の 60 行目（`reorderItemsInList` の対象外のリスト）と、カードが挙げていない Content の 80 行目（`deleteItemFromList` の対象外のリスト）は、`todo-lists` 全体では実行済みだった。それぞれ `todoItemDetailActions.test.ts` の「対象リストのみ変更し他のリストは変更しない」と、`todoListConfirmDeleteActions.test.ts` の「対象外のリストは変更されない」が通している。ただし `helpers.test.ts` だけで測ると、どちらも未実行である（`updateItemTitleInList` は `helpers.test.ts` から一度も呼ばれておらず、87〜101 行目がまるごと未実行。項目の `: item` の分岐（Content 58 行目、Structure 20・42 行目）も、`helpers.test.ts` だけでは未実行）。

## 決めたこと

1. **本番のコードは変えない。** テストだけを足す。足すテストは今の振る舞いを固定するもので、足した時点で通るのが正しい。検知力は、各テストが狙いの変異で落ちることで確かめる（「変異の一覧」）。

2. **`deleteItemFromList` と `reorderItemsInList` の対象外のリストも範囲に含める。** どちらも全体では実行済みだが、既存のテストは変異を見分けられない。2026-12-07 に実際に入れて確かめた。
   - `deleteItemFromList`: 74 行目の `list.id === listId` を `true` にしても、`todoListConfirmDeleteActions.test.ts` は 5 件すべて通る。そのテストは list-2 の項目の件数と ID だけを見ており、list-2 には削除する ID（`item-1`）が無いので、条件を外しても list-2 の中身は変わらない（新しいオブジェクトになるが、参照を見ていない）。
   - `reorderItemsInList`: 60 行目を `if (false) return list;` にしても、`todoItemDetailActions.test.ts` は 5 件すべて通る。そのテストの list-2 は項目が空で、62〜70 行目の範囲外の判定（`fromIndex` の 0 が length の 0 以上）で同じ参照が返るので、対象外の判定を外しても `toBe(list2)` が通る（L-616 の偶然の一致）。

   7 つの関数すべてに同じ形のテストを置き、カードの「対象外のリストが変わらない」を関数ごとにそろえて固定する。

3. **対象外のリストは `toBe` で同じ参照を確かめ、作り直した同じ内容とも `toEqual` で比べる。** 本番の関数は対象外のリストを作り直さずにそのまま返す。条件を外す・逆にする変異では、対象外のリストも `{ ...list, ... }` で作り直されるので、参照が変わる。参照が同じなら `updatedAt` も変わらないので、`updatedAt` だけを別に見ることはしない。ただし `toBe` は、渡したオブジェクトをその場で書き換える誤り（`list.items.push(...)` や `list.updatedAt = ...`）を見分けられない（書き換えられた後のオブジェクトと自分自身を比べる）。そこで、対象外のリストを作る関数（`createOtherList`）をもう一度呼んで作った、呼ぶ前と同じ内容のリストとも `toEqual` で比べる。これで、カードの「updatedAt も変わらない」も、その場での書き換えを含めて確かめる。渡したオブジェクトを期待に使い回さない（L-171 と同じ考え方）。

4. **対象外のリストは、対象のリストと同じ項目の ID（`item-1`・`item-2`）と、上げ下げのどちらでも変わる `indent: 1` を持たせる。** 対象外の判定を外したとき、list-2 の `item-1` も切り替わる・消える・名前が変わる・インデントが変わる。参照の比較だけでなく中身の比較でも落ち、項目を 2 つ置くので `reorderItemsInList`（0 → 1）も list-2 を実際に並び替える（L-616）。

5. **対象のリストが変わったことも同じテストで確かめる。** 対象のリストの項目（関数ごとに変わる欄）と、`updatedAt` が偽の時刻（`2026-03-07T12:00:00.000Z`）になったことを見る。対象外の判定を逆にする変異（`!==` ↔ `===`）では、対象のリストがそのまま返るので、この確認で落ちる。対象外の判定を外す変異（`true`・`if (false)`）は、対象外のリストの確認で落ちる。1 つのテストで両方の変異を見分ける。

6. **並び替えを拒む 5 つの条件は、条件ごとに別のテストにし、拒む値と動く値を対で置く。** 項目は平らな `a`・`b`・`c`（length 3）。
   - `fromIndex` が `-1` なら元のリスト（`toBe`）、`0` なら動く（`[b, a, c]`）。
   - `toIndex` が `-1` なら元のリスト、`0` なら動く（from 1 → to 0 で `[b, a, c]`）。
   - `fromIndex` が `3`（length）なら元のリスト、`2`（length − 1）なら動く（`[c, a, b]`）。
   - `toIndex` が `3`（length）なら元のリスト、`2`（length − 1）なら動く（`[b, c, a]`）。
   - `fromIndex` と `toIndex` が同じ（1・1）なら元のリスト。

   各条件を外す変異は、その条件の拒む値のテストだけで落ちる（ほかの 4 つの条件は外した条件の値で通らないため）。境界を緩める変異（`< 0` → `< -1`、`>= length` → `> length`）は拒む値で、境界を狭める変異（`< 0` → `<= 0`、`>= length` → `>= length - 1`）は動く値で落ちる。

   拒むときは `toBe` で元のリストと同じ参照であることを確かめる。`toEqual` や ID の並びでは足りない。たとえば `fromIndex < 0` を外すと、`fromIndex = -1` では `getItemBlockEndIndex` が `-1` を返し、移動する塊が空になって、並びが元と同じで `updatedAt` だけが新しいリストが返る。ID の並びの比較はこれを見分けられない（L-616）。

7. **自分の子の範囲への移動は、親 P（子 C1・C2、どちらも `indent: 1`）と後ろの S（length 4、P の `blockEndIndex` は 3）で確かめる。**
   - 「自分の子 C1・C2 の位置へは移動せず元のリストを返す」: from 0 → to 1（最初の子）と from 0 → to 2（ブロックの最後の子）がどちらも `toBe` で元のリスト。
   - 「ブロックの直後の位置へは子と一緒に移動する」: from 0 → to 3（`blockEndIndex`、S）が `[S, P, C1, C2]`。
   - 「後ろから前への移動（C2 → C1 の位置）は、自分の子の範囲の判定に当たらず移動する」: from 2 → to 1 が `[P, C2, C1, S]`。C2 の `blockEndIndex` は 3 で、to 1 は `toIndex < blockEndIndex` を満たすが、`toIndex >= fromIndex` が偽なので拒まない。
   - `toIndex < blockEndIndex` を `<=` にする変異は、to 3 を拒むので 2 つ目で落ちる。`toIndex < blockEndIndex - 1` にする変異は、to 2（ブロックの最後の子）を通すので 1 つ目で落ちる。条件全体を外すと、to 1・to 2 では並びが元と同じで新しいリストが返るので、1 つ目の `toBe` で落ちる（決めたこと 6 と同じ理由で `toBe` が要る）。`toIndex >= fromIndex &&` を外す変異は、from 2 → to 1 を自分の子の範囲とみなして拒むので、3 つ目で落ちる。

8. **等価な変異は一覧から外す。** 次の 2 つは、どの入力でも結果が変わらないので見分けられない。実際に入れて、`todo-lists` の 219 スイート・1369 件（テストを足した後）がすべて通ることを確かめた。
   - 67 行目の `fromIndex === toIndex` を `false` にする: 同じ位置なら、`fromIndex` は範囲内なので `blockEndIndex >= fromIndex + 1 > toIndex` となり、75 行目の `toIndex >= fromIndex && toIndex < blockEndIndex` が必ず真になって、同じく元のリストを返す。67 行目は 75 行目に含まれる早期の確認である。「fromIndex と toIndex が同じなら元のリストを返す」はカードのケースとして置くが、この変異では落ちない。
   - 75 行目の `toIndex >= fromIndex` を `toIndex > fromIndex` にする: 2 つが違うのは `toIndex === fromIndex` のときだけで、そのときは 67 行目で先に元のリストを返しているので、75 行目に来ない。

9. **追加先はカードの指名どおり `helpers.test.ts`。同じ関数の既存のテストの直後に置く。** 直前のカードで、SRP の確認から「同じ関数の既存テストの隣へ移す」指摘を受けたので、最初から同じ関数のテストが離れないようにする。`helpers.test.ts` は 1 つの `describe("todo list helpers")` の中に、関数ごとのテストがおおむね関数の順に並び、`reorderItemsInList` は場面ごとに入れ子の `describe` に分かれている。
   - `addItemToList`: 「addItemPosition が 'first' でも insertAfterIndex が有効なら指定位置に挿入される」の直後。
   - `toggleItemInList`: 「指定アイテムの完了状態を切り替える」の直後。
   - `deleteItemFromList`: 「指定アイテムを削除する」の直後。
   - `updateItemTitleInList`: 既存のテストが無いので、内容の操作（追加・切り替え・削除）の並びの最後として `deleteItemFromList` の新しいテストの直後。import に `updateItemTitleInList` を足す。`helpers.ts` は先頭で「新規コードは各モジュールを直接 import すること」としているが、`helpers.test.ts` は再エクスポートの入り口を通して 3 つのモジュールを確かめる既存のテストで、カードの指名によりここへ足すため、ファイル内のほかの関数と同じく `../helpers` から import する（PR レビューで足した）。`helpers.ts` をなくすときは、このファイルのテストを各モジュールのテストへ移す。
   - `indentItemInList`・`outdentItemInList`: 「インデントは 0-3 の範囲に収まる」の直後。
   - `reorderItemsInList`: 「子アイテムを並び替えるとその子孫も一緒に移動する」の直後（既存の入れ子の `describe("移動先アンカーに子孫がいる場合の並び替え（データ破損の防止）")` の前）に、対象外のリストのテスト（ほかの関数と同じく最上位の `it("reorderItemsInList は…")`）を置き、その後に新しい入れ子の `describe("reorderItemsInList が移動を拒む条件の境界")` を置いて、5 つの条件・親子の 3 件をまとめる（SRP の確認で、対象外のリストのテストを入れ子の外へ出した。入れ子の部品を使わず、名前が 2 つの責務を「と」でつないでいたため）。親子の 3 件は同じ項目を使うので、さらに `describe("親 P（子 C1・C2）と後ろの S のリストで自分の子の範囲を判定するとき")` に入れる（SRP の確認で、C2 を動かすテストも入るため「親 P（子 C1・C2）を移動するとき」から改名した。`createParentList` はこの describe の中に置く）。

   ファイルの末尾の「〜は getItemIndentLevel に委譲して…」の 3 件は、今回の範囲の外の既存の並びなので動かさない。

10. **テストの共通の部品はファイルの先頭の `createList`・`createItem` の後に置く。** `createScopeItems`（`item-1`・`item-2`、どちらも `indent: 1`）と `createOtherList`（id `list-2`、`createScopeItems()` の項目）。対象のリストは `createList({ items: createScopeItems() })` で作る。並び替えの入れ子の `describe` の中に、平らなリストを作る `createFlatList`、親子のリストを作る `createParentList`（親子の describe の中）、並び替えた後の ID の並びを返す `reorderIds` を置く。

11. **テスト名は確かめている中身に合わせる（L-168）。** 対象外のリストのテストは「〜は対象のリストだけを変更し、対象外のリストは同じ参照のまま返す」（追加は「だけに追加し」、切り替えは「対象のリストの指定した項目だけを切り替え」、削除は「だけから削除し」、並び替えは「対象のリストだけを並び替え」）とし、対象のリストの変化と対象外の参照の両方を確かめていることを名前に出す。拒む値と動く値を対で置くテストは「〜なら元のリストを返し、〜なら移動する」と両方を名前に書く。

## 確かめるケース

既定は、偽の時刻が `2026-03-07T12:00:00.000Z`、リストの `updatedAt` が `2026-03-07T00:00:00.000Z`。対象外のリストは `createOtherList()`（id `list-2`、`item-1`・`item-2`、どちらも `indent: 1`）。対象のリストは id `list-1` で同じ項目。

1. `addItemToList(…, "list-1", new)` → 対象の ID の並びが `[item-1, item-2, new]`、`updatedAt` が偽の時刻。対象外は同じ参照で、作り直した内容と等しい。
2. `toggleItemInList(…, "list-1", "item-1")` → 対象の完了状態が `[true, false]`（操作した `item-1` だけが完了。同じリストの `item-2` は変わらない）、`updatedAt` が偽の時刻。対象外は 1 と同じ。テスト名は「toggleItemInList は対象のリストの指定した項目だけを切り替え、対象外のリストは同じ参照のまま返す」とし、指定した項目だけを切り替えることを名前に出す。
3. `deleteItemFromList(…, "list-1", "item-1")` → 対象の ID の並びが `[item-2]`、`updatedAt` が偽の時刻。対象外は 1 と同じ。
4. `updateItemTitleInList(…, "list-1", "item-1", "Renamed")` → 対象のタイトルが `[Renamed, Task]`、`updatedAt` が偽の時刻。対象外は 1 と同じ。
5. `indentItemInList(…, "list-1", "item-1")` → 対象のインデントが `[2, 1]`、`updatedAt` が偽の時刻。対象外は 1 と同じ。
6. `outdentItemInList(…, "list-1", "item-1")` → 対象のインデントが `[0, 1]`、`updatedAt` が偽の時刻。対象外は 1 と同じ。
7. `reorderItemsInList(…, "list-1", 0, 1)` → 対象の ID の並びが `[item-2, item-1]`、`updatedAt` が偽の時刻。対象外は 1 と同じ。
8. `fromIndex` が -1 → 元のリスト（`toBe`）。0 → 1 は `[b, a, c]`。
9. `toIndex` が -1 → 元のリスト。1 → 0 は `[b, a, c]`。
10. `fromIndex` が 3（length） → 元のリスト。2 → 0 は `[c, a, b]`。
11. `toIndex` が 3（length） → 元のリスト。0 → 2 は `[b, c, a]`。
12. `fromIndex` と `toIndex` が 1・1 → 元のリスト（等価な変異のため検知力は無い。決めたこと 8）。
13. 親 P（子 C1・C2）を 0 → 1、0 → 2 → どちらも元のリスト。
14. 親 P を 0 → 3（ブロックの直後） → `[S, P, C1, C2]`。
15. 同じリストで C2 を 2 → 1（後ろから前、C1 の位置） → `[P, C2, C1, S]`（自分の子の範囲の判定に当たらない）。

テストは 15 件増え、`helpers.test.ts` は 26 件から 41 件になる。

## 変異の一覧

行番号は今のコード（2026-12-07、`faf9801`）で実測した。C は `todoListItemContentMutations.ts`、S は `todoListItemStructureMutations.ts`。「全体」は `helpers.test.ts` 全体で落ちた件数（足した後の 41 件中）、「既存」は足す前の `helpers.test.ts`（26 件）で落ちた件数。2026-12-07 に下書きのテストで全部を実際に入れて確かめた。

| #   | ファイル・行 | 元                                                     | 変異                                 | 落ちるケース | 全体 | 既存 |
| --- | ------------ | ------------------------------------------------------ | ------------------------------------ | ------------ | ---- | ---- |
| 1   | C 24         | `list.id !== listId`                                   | `list.id === listId`                 | 1            | 7    | 6    |
| 2   | C 24         | `if (list.id !== listId) return list;`                 | `if (false) return list;`            | 1            | 1    | 0    |
| 3   | C 52         | `list.id === listId`                                   | `list.id !== listId`                 | 2            | 2    | 1    |
| 4   | C 52         | `list.id === listId`                                   | `true`                               | 2            | 1    | 0    |
| 5   | C 74         | `list.id === listId`                                   | `list.id !== listId`                 | 3            | 2    | 1    |
| 6   | C 74         | `list.id === listId`                                   | `true`                               | 3            | 1    | 0    |
| 7   | C 93         | `list.id === listId`                                   | `list.id !== listId`                 | 4            | 1    | 0    |
| 8   | C 93         | `list.id === listId`                                   | `true`                               | 4            | 1    | 0    |
| 9   | S 14         | `list.id === listId`                                   | `list.id !== listId`                 | 5            | 2    | 1    |
| 10  | S 14         | `list.id === listId`                                   | `true`                               | 5            | 1    | 0    |
| 11  | S 36         | `list.id === listId`                                   | `list.id !== listId`                 | 6            | 2    | 1    |
| 12  | S 36         | `list.id === listId`                                   | `true`                               | 6            | 1    | 0    |
| 13  | S 60         | `list.id !== listId`                                   | `list.id === listId`                 | 7            | 15   | 8    |
| 14  | S 60         | `if (list.id !== listId) return list;`                 | `if (false) return list;`            | 7            | 1    | 0    |
| 15  | S 63         | `fromIndex < 0 \|\|`                                   | `false \|\|`                         | 8            | 1    | 0    |
| 16  | S 63         | `fromIndex < 0`                                        | `fromIndex < -1`                     | 8            | 1    | 0    |
| 17  | S 63         | `fromIndex < 0`                                        | `fromIndex <= 0`                     | 8            | 9    | 5    |
| 18  | S 64         | `toIndex < 0 \|\|`                                     | `false \|\|`                         | 9            | 1    | 0    |
| 19  | S 64         | `toIndex < 0`                                          | `toIndex < -1`                       | 9            | 1    | 0    |
| 20  | S 64         | `toIndex < 0`                                          | `toIndex <= 0`                       | 9            | 3    | 1    |
| 21  | S 65         | `fromIndex >= list.items.length \|\|`                  | `false \|\|`                         | 10           | 1    | 0    |
| 22  | S 65         | `fromIndex >= list.items.length`                       | `fromIndex > list.items.length`      | 10           | 1    | 0    |
| 23  | S 65         | `fromIndex >= list.items.length`                       | `fromIndex >= list.items.length - 1` | 10           | 2    | 1    |
| 24  | S 66         | `toIndex >= list.items.length \|\|`                    | `false \|\|`                         | 11           | 1    | 0    |
| 25  | S 66         | `toIndex >= list.items.length`                         | `toIndex > list.items.length`        | 11           | 1    | 0    |
| 26  | S 66         | `toIndex >= list.items.length`                         | `toIndex >= list.items.length - 1`   | 11           | 7    | 4    |
| 27  | S 75         | `toIndex < blockEndIndex`                              | `toIndex <= blockEndIndex`           | 14           | 5    | 2    |
| 28  | S 75         | `toIndex < blockEndIndex`                              | `toIndex < blockEndIndex - 1`        | 13           | 1    | 0    |
| 29  | S 75         | `if (toIndex >= fromIndex && toIndex < blockEndIndex)` | `if (false)`                         | 13           | 1    | 0    |
| 30  | S 75         | `toIndex >= fromIndex && toIndex`                      | `toIndex`                            | 15           | 5    | 2    |
| 31  | C 56         | `item.id === itemId`                                   | `true`                               | 2            | 1    | 0    |

- 足す前の `helpers.test.ts` で生き残るのは 19 個（2・4・6・7・8・10・12・14・15・16・18・19・21・22・24・25・28・29・31）。足した後は 31 個すべてが落ちる。
- 31 は設計書のレビュー（第 2 周）で足した。切り替えのケースで操作した項目しか見ておらず、同じリストのほかの項目まで完了にする誤りが生き残るため、ケース 2 は項目すべての完了状態を確かめる。足す前の `helpers.test.ts`（26 件）でも `todo-lists` 全体（1354 件）でも生き残ることを実測した。「全体」の 1 件は見込みで、実装で実測する。
- 「落ちるケース」は狙いのケースで、`-t` で狙いのテストだけを実行しても落ちる。全体で 2 件以上落ちる変異は、狙いのケースのほかに既存のテストや別のケースも落ちる。
  - 1・3・5・9・11・13: 判定を逆にすると対象のリストが変わらないので、同じ関数の既存のテストも落ちる。13 は、並び替えの既存のテストのほとんどが落ちる。
  - 17・20・23・26: 境界を狭めると、その境界の値で動くはずの既存のテストやほかのケースも落ちる。17 はケース 7・8・11・14 などで from 0 を使うため 9 件。
  - 27: ケース 7（`item-1` の塊の終わりは 1 で、0 → 1 を拒む）・8（0 → 1）・14 と、既存の前方移動の 2 件。
  - 30: 後方移動を全部拒むので、ケース 9（1 → 0）・10（2 → 0）・15（2 → 1）と、既存の後方移動の 2 件。狙いはケース 15 とする。プランのレビュー（第 2 周）までは狙いをケース 9 としていたが、ケース 9 は `toIndex` の下限の境界のテストで、変異 20 と同じ expect（動く値の ID の並び）・同じ受け取った値（`[a, b, c]`）で落ち、`-t` 単独では 20 と見分けられなかった。そこで自分の子の範囲の判定だけに当たるケース 15 を足した。ケース 15 は変異 17・20・23・27・28・29 では落ちず、変異 30 では受け取った値が `[P, C1, C2, S]`（元のまま）になって落ちることを実測した。
  - 13: 対象のリストを並び替えないので、ケース 15 も落ちる（全体 15 件）。
- 等価な変異（決めたこと 8）: 67 行目の `fromIndex === toIndex` → `false`、75 行目の `toIndex >= fromIndex` → `toIndex > fromIndex`。一覧から外した。

## 代替

- **対象外のリストのテストを `it.each` で 7 つの関数にまとめる。** 関数ごとに対象のリストで確かめる欄（完了・タイトル・インデント・ID の並び）と引数が違い、表にすると期待の書き方が関数の数だけ分かれる。また、同じ関数の既存のテストの隣に置けなくなる（決めたこと 9）。採らない。
- **新しい `describe("対象外のリスト")` に 7 つの関数のテストをまとめる。** 同じ関数のテストがファイルの中で離れ、直前のカードで受けた指摘と同じ形になる。採らない。
- **対象外のリストの `updatedAt` だけを `toBe` で見る。** カードの文面どおりだが、項目が書き換わる・消える誤りは `updatedAt` に出ない。同じ参照と、作り直した内容との一致で見る（決めたこと 3）。採らない。
- **`deleteItemFromList`・`reorderItemsInList` の対象外のリストは、既に実行済みなので範囲外にする。** 既存のテストは条件を外す変異で落ちないと確かめた（決めたこと 2）。採らない。
- **`todoListConfirmDeleteActions.test.ts`・`todoItemDetailActions.test.ts` の既存のテストを強める。** カードの追加先は `helpers.test.ts` で、そちらは呼び出し側の関数のテストである。範囲を広げない。採らない。

## テスト

- 足した後、次で `todoListItemContentMutations.ts` と `todoListItemStructureMutations.ts` の文・分岐・関数・行がすべて 100% になることを確かめる（下書きで確かめた。`helpers.test.ts` だけで 100% になる）。
  - `npx jest src/features/todo-lists/__tests__/helpers.test.ts --coverage --collectCoverageFrom='src/features/todo-lists/todoListItem*Mutations.ts'`
  - `npx jest src/features/todo-lists --coverage --collectCoverageFrom='src/features/todo-lists/todoListItem*Mutations.ts'`（219 スイート・1369 件）
- 変異は「変異の一覧」の 31 個を 1 つずつ入れる。手順は次のとおり（L-175）。
  - 変異を入れる前に、元のコードで `helpers.test.ts` が 41 件すべて通ることを確かめる。
  - 控えを取り、行番号を指定して書き換える（`perl -i -pe 's/\Q<元>\E/<変異>/ if $. == N'`）。`git checkout`・`git stash` は使わない。
  - `diff` で狙いの行だけが変わったことを確かめてから実行する。
  - `helpers.test.ts` 全体で落ちた件数が「全体」と同じで、狙いのケースが落ちたことを確かめる。失敗のメッセージで、狙った `expect`（対象外のリストは `toBe(otherList)`、対象のリストは並び・欄・`updatedAt`、拒む条件は `toBe(list)`、動く値は ID の並び）で落ちたことを確かめ、受け取った値も記録する（変異ごとの expect と受け取った値は実装プランの Task 4 Step 2 の表）。
  - `-t` で狙いのテストだけを実行して落ちること、実行された件数が 1 件（ほかの 40 件はスキップ）であることを確かめる。
  - 控えから書き戻し、`cmp` で一致することを確かめる。
- `npm run verify` を通す。

## 影響範囲

テストだけを足す。本番の振る舞いは変わらない。`helpers.test.ts` は `getItemIndentLevel` をモックしているが、`beforeEach` で本物の実装を差し込んでいるので、ブロックの範囲（`getItemBlockEndIndex`）は本物の計算で確かめる。

## 関係する知見

実装の前に `/Users/mash/Desktop/dev-flow-kit/lessons/review-lessons.md` の「優先度 A のチェックリスト」を確かめた。関係するのは次の項目。

- L-541（優先度 A）: 配列の位置を指定した移動で範囲の確認を省くと、範囲外の位置で壊れる。`reorderItemsInList` の範囲の確認は 62〜70 行目にあるが、どのテストも固定していなかった。条件ごとに外す・ずらす変異で落ちるテストを置く（決めたこと 6）。
- L-457（優先度 A）: 平らな配列の親子の塊の移動で、移動先の子孫を吸収する。今回は移動先が自分の子の範囲のときに拒むことを固定する（決めたこと 7）。移動先の子孫の扱いは既存の `describe("移動先アンカーに子孫がいる場合の並び替え（データ破損の防止）")` が固定している。
- L-059（優先度 A）: モックしたテストでは本物を確かめられない。`getItemIndentLevel` はモックだが本物の実装を差し込んでいる（「影響範囲」）。
- L-065（優先度 A）: サブエージェントの「確認済み」をそのまま信じない。実装では、変異ごとの件数（全体・`-t`）と `cmp` の結果を記録して確かめる。

ほかに、優先度 B の次の項目を確かめた。

- L-168: テスト名は確かめている中身に合わせる（決めたこと 11）。「〜しない」「元のリストを返す」は、参照と内容の両方を確かめる。
- L-175: 変異の前提（適用されたか、狙いの行だけが変わったか、落ちた理由が狙いどおりか）を確かめる（「テスト」）。
- L-616: 偶然の一致で変異が生き残らないようにする。項目が空の対象外のリスト（既存の `todoItemDetailActions.test.ts`）や、削除する ID を持たない対象外のリスト（既存の `todoListConfirmDeleteActions.test.ts`）は、条件を外しても同じ結果になる（決めたこと 2）。範囲外の位置では並びが元と同じ新しいリストが返るので、`toBe` で確かめる（決めたこと 6・7）。境界は拒む値と動く値を対で置く。
- L-203: 文書の古さ。この設計書の行番号は `faf9801` のもの。実装の途中でテストを移したり名前を変えたりしたら、この設計書と実装プランの該当箇所（決めたこと 9・11、ケースの一覧、変異の `-t` のパターン）も直す。

## 未確認の点

- 変異は 2026-12-07 に下書きのテスト（実装プランのコードと同じもの）で全部入れて確かめたが、実装のときに入れ直して確かめる。
- `todo-lists` 全体の実行で、等価な変異 67 行目を入れた 1 回目の実行の件数の行が 1364 件と出た（失敗は 0 件）。入れ直した 2 回目は 219 スイート・1368 件（ケース 15 を足す前）がすべて通った。1 回目の件数の違いの理由は確かめていない。設計書のレビューで同じ変異を 2 回入れ直したときは、2 回とも 1368 件で再現しなかった。ケース 15 を足した後（プランのレビュー第 2 周の反映）に入れたときは 1369 件がすべて通った。
