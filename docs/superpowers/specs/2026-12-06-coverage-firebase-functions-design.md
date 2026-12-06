# カバレッジの集計対象に firebase-functions/src を加える（設計）

- 対象カード: スクラムかんばん #40「カバレッジの集計対象に firebase-functions/src を加える」（https://scrum-board-ajs5phscdq-an.a.run.app/items/40?project=8）
- 日付: 2026-12-06

## 背景

- ルートの Jest（`jest.config.ts`）は、`testMatch` で `firebase-functions/src/**/__tests__` のテストも実行している。
- しかし `collectCoverageFrom` は `src/**` だけなので、`npm run test:ci` のカバレッジに `firebase-functions/src` のファイルは出ない。認可・利用上限・データの書き戻しなど、サーバー側の未テストの箇所が、定期のカバレッジ確認で見えない。
- 試しに `firebase-functions/src/**/*.ts`（`__tests__` を除く）を加えて firebase-functions のテストだけを走らせると、146 ファイルが集計に入った。
  - そのうち 17 ファイルは、型の定義（`type`・`interface`・`import type`）と、ほかのモジュールの再エクスポート（`export … from`）だけでできている。型の定義は変換後に何も残らず、再エクスポートは実行時に別のモジュールへ転送するだけで、どちらもテストで確かめる処理を持たない。この設計書では、このようなファイルを「確かめる処理を持たない」と呼ぶ。
  - `coverageProvider: "v8"` では、テストが読み込まないファイルは全行が未実行になる。確かめる処理を持たないファイルも、読み込まれなければ 0% として数えられ（再エクスポートは、読み込まれれば転送のコードが実行済みになる）（例: `bugReport/types.ts` の 72 行）、本当の未テストの箇所と見分けがつかない。
  - 確かめる処理を持つのに一度も読み込まれないファイル（`index.ts`（関数のエントリ）、`firebase-init.ts`、`agentApi/agentApi.ts`）も 0% で出る。これはカードの目的どおり、見えるべき未テストの箇所である。

## 目的

- `npm run test:ci` のカバレッジに、`firebase-functions/src` の確かめる処理を持つファイルがすべて出るようにする（カードの完了条件）。
- 確かめる処理を持たないファイルは集計から外し、0% の表示で本当の未テストの箇所を埋もれさせない。
- 外すファイルの一覧が実態とずれたら（型だけのファイルに処理が入った、新しい型だけのファイルができた）、テストで気づけるようにする。

## 決めたこと

1. **`collectCoverageFrom` に `firebase-functions/src/**/*.ts` を足し、`firebase-functions/src/**/__tests__/**` を除く。** `__tests__` には、テストではない補助のファイル（`agentApi/__tests__/fakeFirestore.ts` など）があり、`*.test.ts` ではないので Jest の既定では集計に入ってしまうため。
2. **確かめる処理を持たないファイルは、パスを 1 つずつ書いて除く。** カードは「型だけの `types.ts`、re-export だけの `index.ts`」と書いているが、名前では決められない。
   - 型だけのファイルは `types.ts` のほかに `expenseTypes.ts`・`journalTypes.ts`・`handlerDeps.ts`・`workoutRecordCommands.ts` がある。
   - `index.ts` には確かめる処理を持つもの（関数のエントリ `firebase-functions/src/index.ts`、定数を持つ `agentApi/operations/index.ts`）がある。
   - `**/types.ts` や `**/index.ts` のような名前の glob で除くと、確かめる処理を持つファイルまで隠れる、または型だけのファイルが残る。そのため、パスの一覧にする。
3. **一覧は `jest.config.ts` の中の定数にし、理由をコメントで書く。** 一覧は設定と同じ場所に置き、設定を読む人がその場で分かるようにする。
4. **「確かめる処理を持たない」の判定。** TypeScript の構文木で、ファイルの最上位の文がすべて次のどれかなら、確かめる処理を持たないとする（判定の関数の名前は `hasNoTestableCode`）。型の宣言は変換後に何も残らないため、再エクスポートは転送だけで分岐も計算も無いため、除いてよいとする。
   - `type` の宣言、`interface` の宣言
   - 型だけの import（`import type …`、または名前付きの import の要素がすべて `type` 付き）
   - 型だけの export（`export type { … }`）
   - 再エクスポート（`export … from "…"`）

   これ以外（`const`・`function`・`class`・`enum`・値の import・副作用の import など）が 1 つでもあれば、確かめる処理を持つとする。値の import は、型としてしか使っていなくても確かめる処理を持つ側に倒す（集計に残るだけで、未テストを隠すことはないため）。

5. **契約テストで、設定と実態のずれを検出する。** `src/__tests__/jestCoverageConfig.contract.test.ts`（`@jest-environment node`）を足す。`jest.config.ts` の `collectCoverageFrom` を、Jest が使うのと同じ照合（`jest-util` の `globsToMatcher`。Jest の `shouldInstrument` もこれを使う）で、`firebase-functions/src` の全ファイルに当てる。判定の関数は `src/__tests__/jestCoverageConfig.helpers.ts` に置く（既存の `reactCompilerContract.helpers.ts` と同じ形）。
   - `jest-util` は jest の間接の依存（`@jest/transform` などが依存し、`node_modules` の直下に hoist されている）で、`package.json` の直接の依存には無い。Jest と同じ照合を使うことを優先し、直接の依存には足さない（版は jest の側が決める）。hoist の配置が変わると解決できなくなることがあるが、そのときは契約テストが import の失敗で落ちるので気づける。lint に直接の依存に無いパッケージの import を禁じる規則は無い。
6. **`docs/03-testing/README.md` に、カバレッジの集計対象と、外すファイルの決め方・契約テストを 1 段落書く。** 確かめる処理を持たないファイルを外す規則は、今は `firebase-functions/src` だけにあり、`src` 側には無いことも書く。
7. **`jest-util` が解決できなくなったときの対処。** 依存の木が変わって `jest-util` が import できなくなったら、`jest` が使っている版（`npm ls jest-util` で確かめる）に合わせて devDependencies に足す（L-1527）。

## 代替と選んだ理由

- (a) パスの一覧だけで、テストは無し。一覧と実態のずれに気づけない。とくに、型だけのファイルに処理が入ると、その処理は集計から隠れたまま未テストになる。
- (b) 一覧の各パスが確かめる処理を持たないことだけを確かめる（ケース 3）。未テストを隠す害だけを防ぐ。
- (c) (b) に、確かめる処理を持つファイルがすべて集計に入ること（ケース 1）と、新しく確かめる処理を持たないファイルができたら一覧に足すこと（ケース 2）を加える。

(c) を選ぶ。(b) でも判定の関数は必要で、ケース 1・2 はその関数とファイルの列挙を使えば少しの費用で足せるため。防ぐ害はケースで違う。ケース 1・3 は未テストを隠すことを防ぎ、ケース 2 は 0% の表示が増えて本当の未テストが埋もれることを防ぐ。

## 確かめるケース

契約テスト（`jestCoverageConfig.contract.test.ts`）:

0. 前提: 列挙した `firebase-functions/src` の `__tests__` の外の `.ts` が 100 件以上あり、そのうち確かめる処理を持たないと判定されたものが 1 件以上ある（列挙の起点がずれて 0 件になると、1〜3 が何も確かめずに通るため。L-623・L-690）。
   - あわせて、`firebase-functions/src` の `__tests__` の外に、`.ts` 以外のソース（`.mts`・`.cts`・`.js`・`.tsx`）と `.d.ts` が無いことを確かめる。前者は集計の glob と列挙の両方から抜け（処理を持つ `.mts` などが黙って集計から抜ける）、`.d.ts` は列挙から抜けるのに集計に入るため、どちらも契約のケースで確かめられなくなる。
1. `firebase-functions/src` の `__tests__` の外の `.ts` のうち、確かめる処理を持つファイルはすべて集計に入る。集計に入らないものがあれば、そのパスを失敗のメッセージに出す。
2. 確かめる処理を持たないファイルは、すべて集計から外れる。外れていないものがあれば、パスを出し、一覧に足すように促す。
3. 除外の一覧の各パスは、実在し、確かめる処理を持たない。確かめる処理を持つものがあれば、パスを出し、一覧から外すように促す（型だけのファイルにコードが入った場合）。
4. `__tests__` の中の補助のファイル（`agentApi/__tests__/fakeFirestore.ts`）は集計に入らない。
5. 具体的な代表で確かめる（判定の関数は使わず、設定だけを照合する。判定の誤りで 1〜3 が同時に崩れても、意味のある失敗にするため）:
   - 関数のエントリ `firebase-functions/src/index.ts` と、定数を持つ `agentApi/operations/index.ts` は集計に入る。
   - `bugReport/types.ts` と、再エクスポートだけの `agentApi/validation/index.ts` は集計から外れる。
6. 既存の `src` の集計は変わらない: `src/lib/` の `.ts` は入り、`src/app/` の下・`.d.ts`・`.stories.tsx` は入らない。

判定の関数の単体のケース（`src/__tests__/jestCoverageConfig.helpers.test.ts`。ソースの文字列を渡す）:

7. `type`・`interface`・`import type`・`export type { … }`・`export … from` だけ → 確かめる処理を持たない。
8. 名前付きの import の要素がすべて `type` 付き（`import { type A } from …`）→ 持たない。1 つでも値の要素がある（`import { type A, b } from …`）→ 持つ。
9. `export const`・`function`・`enum`・副作用の import（`import "./x"`）・`export default`・型の宣言と値の混在 → 持つ。default の値と `type` の要素を持つ import（`import A, { type B } from …`）、空の名前付きの import（`import {} from …`。読み込んだ先の処理が動く）、出どころの無い export（`export {};`）→ 持つ。
10. 空のファイル → 持たない。

## 範囲に含めないこと

- `src` 側の型だけのファイルの除外（同じ問題があるかもしれないが、このカードは firebase-functions/src の追加に絞る）。別のカードの候補として、最後の報告で引き継ぐ。
- カバレッジの閾値（`coverageThreshold`）の設定と、CI でのカバレッジの実行（CI は今 `npm test` を実行していて、カバレッジは取っていない）。
- 見つかった未テストの箇所（`agentApi/agentApi.ts` など）へのテストの追加。
- `firebase-functions/scripts` など、`src` の外のファイル。

## 注意する知見

- L-175: 変異の確認の前提（変異が当たったか、基準で通るか、狙った理由で落ちたか）を確かめる。
- L-616: データの偶然の性質で誤りが隠れる。代表のケース（5）で、判定と設定の両方が同時に誤っても気づけるようにする。
- L-203: 設定を変えたら、手順書（`docs/03-testing/README.md`）も合わせる。
- L-637: 手元の検証コマンドと CI の食い違い。CI はカバレッジを取らない（`npm test` を実行する）ので、この変更で CI の手順も CI の実行時間も変わらない。
- L-623・L-690: 列挙が 0 件のまま通る空振りを、前提のケース（0）で防ぐ。
- L-1527: 間接の依存（`jest-util`）に頼る使い方は、依存の木が変わると壊れる（決めたこと 7）。
- L-179: カバレッジの数値は、指標の名前（Lines など）を付けて書き写す。

## テスト

- 契約テストと判定の関数のテストを、`TZ=Asia/Tokyo npx jest src/__tests__/jestCoverageConfig`（契約テストと判定の関数のテストの 2 ファイル）で実行する。
- 変異の確認（本番の設定を scratch に控え、1 つずつ入れて、狙ったケースが落ちることを、ファイル全体と `-t` の単独実行で確かめる。終わったら控えから書き戻し、`cmp` で一致を確かめる）:
  - `firebase-functions/src/**/*.ts` を消す → ケース 1・5
  - `!firebase-functions/src/**/__tests__/**` を消す → ケース 4
  - 除外の一覧から `bugReport/types.ts` を消す → ケース 2・5
  - 除外の一覧に `agentApi/operations/index.ts` を足す → ケース 1・3・5
  - 判定の関数で、再エクスポートを「持つ」側にする → ケース 1・3・7（再エクスポートだけのファイルが「持つ」と判定されるが、除外の一覧に入っているので集計から外れたままになる）
  - 列挙の関数で、拡張子の条件を `.tsx` にする（例外を出さずに列挙が 0 件になる）→ ケース 0・3（ケース 1・2 は 0 件の配列に対して通ってしまう。これがケース 0 の要る理由）
  - 判定の関数で `if (clause.name) return false;` を消す → ケース 9（default の値と type の要素を持つ import）
  - 判定の関数で `bindings.elements.length > 0` を消す → ケース 9（空の名前付きの import）
  - 判定の関数で、出どころの無い export の条件を常に真にする → ケース 9（出どころの無い export）
  - `firebase-functions/src/zz.mts` を一時的に置く → ケース 0（`.ts` 以外のソース）
- 完了条件の確認: `npm run test:ci` を実行し、カバレッジの表に `firebase-functions/src` のファイルが出ること、除外したファイルが出ないことを確かめる。あわせて、出力に `Failed to collect coverage` が無いこと、変更の前後の所要時間、全体の `% Stmts`・`% Branch`・`% Funcs`・`% Lines` の値（表の列の名前のまま）を記録する（PR 本文に書く）。
- 全体の検証: `npm run verify`。
