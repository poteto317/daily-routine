# エージェント API の単純コレクションで、対象以外の要素が変わらないことのテスト（設計）

- 対象カード: スクラムかんばん #35「エージェント API の単純コレクションの更新・削除で、対象以外の要素が変わらないことを確かめる」
- 日付: 2026-12-06

## 背景

- `firebase-functions/src/agentApi/operations/simpleCollection.ts` の `update` は、`items.map((item) => (item.id === id ? updated : item))` で配列全体を作り直し、`changes` として書き戻す。`remove` も `items.filter((item) => item.id !== id)` で配列全体を書き戻す。
- この部品は `budgetCategories`・`budgetIncomeItems`・`budgetExpenseItems`・`todoCategories` の 4 つのコレクションが使っている。
- 既存の `update` と `remove` のテスト（`budgetCollections.test.ts`・`operations/todoCategoryOperations.test.ts`）は、どれも配列が 1 要素だけ。そのため、`update` の「対象でない要素はそのまま返す」分岐は一度も実行されず、`remove` が対象以外を残すことも確かめていない。
- 配列全体を書き戻すので、ここが壊れると対象以外の要素が消えたり書き換わったりする（データの損失）。それでもテストでは気づけない。

## 目的

- 3 要素の配列で、`update` と `remove` が対象以外の要素の値と順序を変えないことを固定する。
- `simpleCollection.ts` の `update` の `map` の両方の分岐を実行する。

## 決めたこと

1. **テストは `operations/todoCategoryOperations.test.ts` に足す。** `todoCategories` は任意の `color` を持つので、「`color: null` で対象の色だけが消え、他の要素の色は残る」をそのまま確かめられる。`simpleCollection.ts` は 4 つのコレクションで同じ実装なので、1 つのコレクションで分岐を固定すれば足りる。本番のコードは変えない。
2. **3 要素の固定データを、既存の `existing` とは別に describe の中に置く。** A・B・C は、名前と色をすべて別の値にする（A と C にも色を持たせ、`color: null` が対象以外に及ばないことが結果に出るようにする）。対象は真ん中の B にする（先頭や末尾だけを特別に扱う誤りも見えるように）。配列の順が `id`・`name`・`createdAt`・`color` のどの昇順・降順とも一致しないように値を決める（例: `id` を `-3`・`-1`・`-2` の順に置き、`createdAt` も配列の順と違う順にする）。値の順と配列の順が偶然一致していると、値で並べ替えて返す誤りでも結果が同じになるため（L-616）。
3. **確かめるケース**（`name` の変更と `remove` は応答（`status`・`body`・`changes`）全体を `toEqual` で比べ、`color: null` は `changes` を `toStrictEqual` で比べる。どれも配列全体と比べるので、順序も固定される）:
   - `update` で B の `name` を変える → `[A, B', C]`。B' は B の `name` だけが変わり、`id`・`color`・`createdAt` は B のまま。A と C は元の値のまま。応答の `category` は B' と同じ。
   - `update` で B に `color: null` → `[A, B から color を除いたもの, C]`。A と C の `color` は残る。この比較だけは `toStrictEqual` にする（`toEqual` は `color: undefined` が残ることとキーが無いことを区別しないため）。
   - `remove` で B を消す → `[A, C]`（順序はそのまま）。応答は `{ deleted: B の id }`。
4. **入力の配列を書き換えないことも確かめる。** `update`（`name` の変更と `color: null` を一緒に渡し、値の上書きとキーの削除の両方の経路を通す）・`remove` の後で、渡した配列（`data.todoCategories`）が元の 3 要素のまま（値が同じ）であることを確かめる。今の実装は `map`・`filter` で新しい配列を作るが、`splice` などで元の配列を書き換える形に変わると、呼び出し元が持つデータまで変わるため。比べる相手は、渡す配列とは別に作った期待値（呼ぶ前に取った `structuredClone`）にする。渡す配列と同じ参照とは比べない（`readArray` は `data` の配列を同じ参照のまま返すので、自分自身との比較になり、何も確かめない）。

## 範囲に含めないこと

- `budgetCollections.test.ts` の各コレクションへの同じケースの追加。4 つのコレクションの違いは config（`field`・`allowedKeys`・parse）だけで、`map` と `filter` は `createSimpleCollection` の中の 1 つの実装である。1 つのコレクションだけを壊す変異は、そのコレクションが工場を使うのをやめない限り作れない（やめたら新しい実装なので、そのときに専用のテストを足す）。そのため、共通の規則のテストが最初の 1 つにしか無いという L-173 の心配は当てはまらない。`field` の取り違えは、既存の `budgetCollections.test.ts` が `changes` のキーで確かめている。
- `simpleCollection.ts` の変更。

## 注意する知見

- L-180: すべての要素に同じ値を与えると、取り違えが結果に出ない。A・B・C は値をすべて変える。
- L-170: 候補が 1 つだけのデータでは、選ぶ処理の誤りが結果に出ない（背景の 1 要素のテスト）。3 要素にする。
- L-460・L-015: 配列全体を書き戻す処理で、対象以外の要素が消える・書き換わる。
- L-589: 自己比較では何も確かめない（決めたこと 4 の `structuredClone`）。
- L-616: データの偶然の性質（値の順と配列の順の一致）で誤りが隠れる（決めたこと 2）。

## テスト

- `TZ=Asia/Tokyo npx jest firebase-functions/src/agentApi/__tests__/operations/todoCategoryOperations.test.ts --coverage --collectCoverageFrom='firebase-functions/src/agentApi/operations/simpleCollection.ts'` で通ること、`simpleCollection.ts` の分岐が 100% になることを確かめる。
- 変異の確認: 本番のファイルを scratch に控え、次の変更を 1 つずつ入れて、追加したテストが落ちることを確かめる（終わったら控えから書き戻し、`cmp` で一致を確かめる）。各変異の前に元の実装で通ること、変異の後に差分で変更が当たったことを確かめる。失敗のメッセージで、狙ったケースの狙った `expect` で落ちたこと（型エラーや準備の失敗ではないこと）を確かめ、ファイル全体と `-t` の単独の両方で落ちることを確かめる（L-175）。変異は次のとおり。`map` の対象でない側を `updated` にする、`map` の結果を `[updated]` にする、`filter` の条件を `!==` から `===` にする、`update` の結果の配列の順序を変える（対象を末尾へ移す）、`update`・`remove` の結果を `id` で並べ替えて返す。あわせて、元のデータを書き換える変異（`update` の `updated` を `Object.assign(existing, patch)` にする、`remove` で `items.splice` により元の配列から消してから返す）を入れ、決めたこと 4 の検査の行で落ちることを確かめる。また、`update` の `changes` の対象だけに `color: undefined` を残す変異（`color: null` のときにキーを消さず `undefined` を入れる）を入れ、「`update` で `color: null` にすると、対象の色だけが消え、ほかの要素の色は残る」の `toStrictEqual` の行で落ちることを確かめる。
- 全体の検証: `npm run verify:fast`。
