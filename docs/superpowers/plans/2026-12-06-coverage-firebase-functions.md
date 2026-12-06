# カバレッジの集計対象に firebase-functions/src を加える 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `npm run test:ci` のカバレッジに `firebase-functions/src` の確かめる処理を持つファイルを入れ、確かめる処理を持たないファイルは外し、一覧と実態のずれを契約テストで検出する。

**Architecture:** `jest.config.ts` の `collectCoverageFrom` にパターンを足し、外すファイルの一覧を同じファイルの定数にする。TypeScript の構文木で「確かめる処理を持たない」を判定する関数を `src/__tests__/jestCoverageConfig.helpers.ts` に置き、契約テストが Jest と同じ照合（`jest-util` の `globsToMatcher`）で設定を全ファイルに当てる。

**Tech Stack:** Jest 30（ts-jest、`coverageProvider: "v8"`）、TypeScript 5 の Compiler API

**設計書:** `docs/superpowers/specs/2026-12-06-coverage-firebase-functions-design.md`

**注意する知見:** L-175・L-616・L-203・L-637・L-623・L-690・L-1527・L-179（設計書の「注意する知見」）

**作業用の置き場所:** ログと控えは、リポジトリの外の `/private/tmp/claude-501/s/323146816349/scratchpad/impl40` に置く（最初に `mkdir -p` する）。リポジトリの中には置かない。

## ファイル

- 作成: `src/__tests__/jestCoverageConfig.helpers.ts`（判定の関数とファイルの列挙）
- 作成: `src/__tests__/jestCoverageConfig.helpers.test.ts`（判定の関数の単体のケース 7〜10）
- 作成: `src/__tests__/jestCoverageConfig.contract.test.ts`（契約テストのケース 0〜6）
- 変更: `jest.config.ts`（`collectCoverageFrom` と除外の一覧）
- 変更: `docs/03-testing/README.md`（カバレッジの集計対象の段落）

## Task 0: 変更前の基準を取る

- [x] **Step 1: 変更前の `npm run test:ci` の所要時間と全体の値を記録する**

Run: `/usr/bin/time -p npm run test:ci > /private/tmp/claude-501/s/323146816349/scratchpad/impl40/testci-before.log 2>&1; tail -5 /private/tmp/claude-501/s/323146816349/scratchpad/impl40/testci-before.log`
Expected: 成功。`real` の秒数と、表の `All files` の行の Stmts・Branch・Funcs・Lines を scratch に控える（PR 本文で使う）。

## Task 1: 判定の関数（TDD）

**Files:** `src/__tests__/jestCoverageConfig.helpers.ts`、`src/__tests__/jestCoverageConfig.helpers.test.ts`

- [x] **Step 1: 失敗するテストを書く**

```ts
/**
 * @jest-environment node
 */
import { hasNoTestableCode } from "./jestCoverageConfig.helpers";

// 判定の関数そのものの確認。契約テスト（jestCoverageConfig.contract.test.ts）は、この判定で
// firebase-functions/src のファイルを分け、jest.config.ts の除外の一覧と照らす。
describe("hasNoTestableCode", () => {
  it.each([
    ["type の宣言", "export type A = { a: string };"],
    ["interface の宣言", "export interface B { b: number }"],
    ["型だけの import", 'import type { A } from "./a";\nexport type C = A;'],
    [
      "要素がすべて type 付きの import",
      'import { type A, type B } from "./a";\nexport type C = A | B;',
    ],
    ["型だけの export", 'import type { A } from "./a";\nexport type { A };'],
    [
      "再エクスポート",
      'export { parse } from "./parse";\nexport * from "./values";',
    ],
    ["空のファイル", ""],
  ])("%s だけなら、確かめる処理を持たない", (_label, source) => {
    expect(hasNoTestableCode(source)).toBe(true);
  });

  it.each([
    [
      "値の要素を含む import",
      'import { type A, b } from "./a";\nexport type C = A;',
    ],
    ["const", "export const a = 1;"],
    ["function", "export function f() { return 1; }"],
    ["enum", "export enum E { A }"],
    ["副作用の import", 'import "./setup";'],
    ["export default", "export default 1;"],
    ["型の宣言と値の混在", "export type A = string;\nexport const b = 1;"],
  ])("%s があれば、確かめる処理を持つ", (_label, source) => {
    expect(hasNoTestableCode(source)).toBe(false);
  });
});
```

- [x] **Step 2: 失敗を確かめる**

Run: `TZ=Asia/Tokyo npx jest src/__tests__/jestCoverageConfig.helpers.test.ts`
Expected: モジュールが無いので FAIL。

- [x] **Step 3: 判定の関数とファイルの列挙を書く**

```ts
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import * as ts from "typescript";

// jest.config.ts のカバレッジの設定を確かめる契約テストの道具。
// 使うテスト: jestCoverageConfig.contract.test.ts
// 判定の関数（hasNoTestableCode）の確認: jestCoverageConfig.helpers.test.ts。
// 列挙（listSourceFiles）が 0 件に崩れたことは、契約テストの前提のケースが捕まえる。

const isTypeOnlyImport = (statement: ts.ImportDeclaration): boolean => {
  const clause = statement.importClause;
  // 副作用の import（import "./x"）は、読み込んだ先の処理を動かすので型だけではない
  if (!clause) return false;
  if (clause.isTypeOnly) return true;
  if (clause.name) return false;
  const bindings = clause.namedBindings;
  return (
    bindings !== undefined &&
    ts.isNamedImports(bindings) &&
    bindings.elements.length > 0 &&
    bindings.elements.every((element) => element.isTypeOnly)
  );
};

/**
 * ファイルが、テストで確かめる処理を持たない（型の宣言と、ほかのモジュールの再エクスポートだけ）か。
 * 型の宣言は変換後に何も残らず、再エクスポートは転送だけで分岐も計算も無い。
 * 値の import は、型としてしか使っていなくても「持つ」側に倒す（集計に残るだけで、未テストを隠さない）。
 */
export const hasNoTestableCode = (source: string): boolean => {
  const file = ts.createSourceFile("file.ts", source, ts.ScriptTarget.Latest);
  return file.statements.every(
    (statement) =>
      ts.isTypeAliasDeclaration(statement) ||
      ts.isInterfaceDeclaration(statement) ||
      (ts.isImportDeclaration(statement) && isTypeOnlyImport(statement)) ||
      (ts.isExportDeclaration(statement) &&
        (statement.isTypeOnly || statement.moduleSpecifier !== undefined)),
  );
};

/** dir の下の `.ts` を、`__tests__` を除いて、rootDir からの `/` 区切りの相対パスで返す */
export const listSourceFiles = (rootDir: string, dir: string): string[] =>
  readdirSync(join(rootDir, dir), { withFileTypes: true, recursive: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        entry.name.endsWith(".ts") &&
        !entry.name.endsWith(".d.ts") &&
        !join(entry.parentPath, entry.name).split(sep).includes("__tests__"),
    )
    .map((entry) =>
      relative(rootDir, join(entry.parentPath, entry.name))
        .split(sep)
        .join("/"),
    )
    .sort();
```

`export type { A };`（`moduleSpecifier` 無し・`isTypeOnly`）は型だけの export として通り、`export { a };`（値の export）は通らない。`readdirSync` の `recursive` と `Dirent.parentPath` は Node 20.12 以降（CI は Node 22・24）。

- [x] **Step 4: 通ることを確かめる**

Run: `TZ=Asia/Tokyo npx jest src/__tests__/jestCoverageConfig.helpers.test.ts`
Expected: 14 件 PASS。

## Task 2: 契約テストと設定（TDD）

**Files:** `src/__tests__/jestCoverageConfig.contract.test.ts`、`jest.config.ts`

- [x] **Step 1: 失敗する契約テストを書く**

```ts
/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { globsToMatcher } from "jest-util";
import config, {
  FUNCTIONS_FILES_WITHOUT_TESTABLE_CODE,
} from "../../jest.config";
import {
  hasNoTestableCode,
  listSourceFiles,
} from "./jestCoverageConfig.helpers";

// jest.config.ts のカバレッジの集計対象の契約テスト。
// firebase-functions/src のうち、確かめる処理を持たない（型の宣言と再エクスポートだけの）ファイルは、
// 読み込まれないと v8 のカバレッジで 0% と数えられ、本当の未テストの箇所が埋もれるため、集計から外している。
// 外す一覧（FUNCTIONS_FILES_WITHOUT_TESTABLE_CODE）と実際のファイルがずれたら、ここで落ちる。
// 照合には、Jest がカバレッジの対象を決めるときと同じ jest-util の globsToMatcher を使う。
// jest-util は jest の間接の依存（package.json に直接の依存は無い）。import できなくなったら、
// `npm ls jest-util` で jest が使う版を確かめ、devDependencies に足す。

const ROOT_DIR = join(__dirname, "..", "..");
const FUNCTIONS_SRC = "firebase-functions/src";

const isCollected = globsToMatcher(config.collectCoverageFrom ?? []);
const functionsFiles = listSourceFiles(ROOT_DIR, FUNCTIONS_SRC);
const readSource = (file: string) => readFileSync(join(ROOT_DIR, file), "utf8");
const withoutTestableCode = functionsFiles.filter((file) =>
  hasNoTestableCode(readSource(file)),
);
const withTestableCode = functionsFiles.filter(
  (file) => !withoutTestableCode.includes(file),
);

describe("jest.config.ts のカバレッジの集計対象（firebase-functions/src）", () => {
  it("前提: 列挙したファイルが 100 件以上あり、確かめる処理を持たないファイルも 1 件以上ある", () => {
    expect(functionsFiles.length).toBeGreaterThanOrEqual(100);
    expect(withoutTestableCode.length).toBeGreaterThanOrEqual(1);
  });

  it("確かめる処理を持つファイルは、すべて集計に入る", () => {
    expect(withTestableCode.filter((file) => !isCollected(file))).toEqual([]);
  });

  it("確かめる処理を持たないファイルは、すべて集計から外れる（新しい型だけのファイルは一覧に足す）", () => {
    expect(withoutTestableCode.filter((file) => isCollected(file))).toEqual([]);
  });

  it("除外の一覧の各パスは実在し、確かめる処理を持たない（処理が入ったら一覧から外す）", () => {
    expect(
      FUNCTIONS_FILES_WITHOUT_TESTABLE_CODE.filter(
        (file) => !withoutTestableCode.includes(file),
      ),
    ).toEqual([]);
  });

  it("__tests__ の中の補助のファイルは集計に入らない", () => {
    expect(
      isCollected(`${FUNCTIONS_SRC}/agentApi/__tests__/fakeFirestore.ts`),
    ).toBe(false);
  });

  it.each([
    [`${FUNCTIONS_SRC}/index.ts`, true],
    [`${FUNCTIONS_SRC}/agentApi/operations/index.ts`, true],
    [`${FUNCTIONS_SRC}/bugReport/types.ts`, false],
    [`${FUNCTIONS_SRC}/agentApi/validation/index.ts`, false],
  ])("代表: %s が集計に入るかは %s", (file, expected) => {
    expect(isCollected(file)).toBe(expected);
  });
});

describe("jest.config.ts のカバレッジの集計対象（src）", () => {
  it.each([
    ["src/lib/storage.ts", true],
    ["src/app/page.tsx", false],
    ["src/types/global.d.ts", false],
    ["src/components/Button.stories.tsx", false],
  ])("%s が集計に入るかは %s", (file, expected) => {
    expect(isCollected(file)).toBe(expected);
  });
});
```

代表と src のケースは、ファイルが実在しなくてもパスの照合だけで確かめる（設定だけを照合し、判定の関数を使わない）。

- [x] **Step 2: 失敗を確かめる**

Run: `TZ=Asia/Tokyo npx jest src/__tests__/jestCoverageConfig.contract.test.ts`
Expected: `FUNCTIONS_FILES_WITHOUT_TESTABLE_CODE` が無いので FAIL（型エラーにはならず、ts-jest の isolatedModules で undefined になり、一覧の確認と、firebase-functions の集計の確認・代表の `true` のケースが落ちる）。

- [x] **Step 3: `jest.config.ts` を変える**

`const config` の前に置く:

```ts
/**
 * firebase-functions/src のうち、テストで確かめる処理を持たない（型の宣言と、ほかのモジュールの再エクスポートだけの）ファイル。
 * coverageProvider が v8 なので、テストが読み込まないファイルは 0% と数えられ、本当の未テストの箇所が埋もれる。そのため集計から外す。
 * 名前（types.ts・index.ts）では決められない（処理を持つ index.ts や、types.ts 以外の型だけのファイルがある）ので、パスで書く。
 * 一覧と実際のファイルのずれは src/__tests__/jestCoverageConfig.contract.test.ts が確かめる。
 */
export const FUNCTIONS_FILES_WITHOUT_TESTABLE_CODE = [
  "firebase-functions/src/agentApi/handlerDeps.ts",
  "firebase-functions/src/agentApi/operations/expenses/expenseTypes.ts",
  "firebase-functions/src/agentApi/operations/expenses/index.ts",
  "firebase-functions/src/agentApi/operations/journal/index.ts",
  "firebase-functions/src/agentApi/operations/journal/journalTypes.ts",
  "firebase-functions/src/agentApi/operations/types.ts",
  "firebase-functions/src/agentApi/operations/workout/index.ts",
  "firebase-functions/src/agentApi/operations/workout/workoutRecordCommands.ts",
  "firebase-functions/src/agentApi/validation/index.ts",
  "firebase-functions/src/bugReport/types.ts",
  "firebase-functions/src/cleanup-helpers/index.ts",
  "firebase-functions/src/date-utils/index.ts",
  "firebase-functions/src/date-utils/types.ts",
  "firebase-functions/src/notification-helpers/index.ts",
  "firebase-functions/src/notification-helpers/types.ts",
  "firebase-functions/src/sync-helpers/index.ts",
  "firebase-functions/src/types.ts",
];
```

`collectCoverageFrom` の末尾に足す:

```ts
    "firebase-functions/src/**/*.ts",
    // __tests__ にはテストではない補助のファイル（fakeFirestore.ts など）がある
    "!firebase-functions/src/**/__tests__/**",
    ...FUNCTIONS_FILES_WITHOUT_TESTABLE_CODE.map((file) => `!${file}`),
```

- [x] **Step 4: 通ることを確かめる**

Run: `TZ=Asia/Tokyo npx jest src/__tests__/jestCoverageConfig`
Expected: 2 ファイルとも PASS。

- [x] **Step 5: Prettier・lint・型**

Run: `npx prettier --write jest.config.ts src/__tests__/jestCoverageConfig*.ts && npx eslint --max-warnings 0 jest.config.ts src/__tests__/jestCoverageConfig*.ts && npm run typecheck`
Expected: エラーも警告も無い。

## Task 3: 手順書

**Files:** `docs/03-testing/README.md`

- [x] **Step 1: `npm run test:ci` のコードブロックの直後に段落を足す**

```markdown
**カバレッジの集計対象**

`npm run test:ci` のカバレッジは、`src`（`src/app` などを除く）と `firebase-functions/src`（`__tests__` を除く）を集計します。`firebase-functions/src` のうち、型の宣言とほかのモジュールの再エクスポートだけのファイルは、テストで確かめる処理を持たないのに、読み込まれないと 0% と数えられるため、`jest.config.ts` の `FUNCTIONS_FILES_WITHOUT_TESTABLE_CODE` で外しています。型の宣言・再エクスポートだけのファイルを足したとき、一覧のファイルに処理を足したとき、一覧のファイルを消した・名前を変えたときは、`src/__tests__/jestCoverageConfig.contract.test.ts` が落ちるので、一覧を直してください。この規則は今は `firebase-functions/src` だけにあり、`src` 側の型だけのファイルは集計に残っています。
```

## Task 4: 変異の確認・完了条件・全体の検証

- [x] **Step 1: 変異ごとに、狙ったケースが落ちることを確かめる**

`git checkout`・`git stash` は使わない。最初に `jest.config.ts`・`src/__tests__/jestCoverageConfig.helpers.ts`・`src/__tests__/jestCoverageConfig.contract.test.ts` を scratch に控える。変異ごとに、元の状態で通ることを確かめ、変更を 1 つ入れて `diff` で当たったことを確かめ、`TZ=Asia/Tokyo npx jest src/__tests__/jestCoverageConfig` の全体と、狙った it を `-t "<it 名の接頭辞>"` で単独に実行した場合の両方で FAIL することを確かめる。`Tests:` の行で、狙った件数が failed で残りが skipped であること（0 件の実行ではないこと）を見る。終わったら控えから書き戻し、`cmp` で一致を確かめる。

| #   | 変異                                                                                                                         | 落ちるはずの it（`-t` に渡す接頭辞）                                                                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | `jest.config.ts` の `"firebase-functions/src/**/*.ts",` を消す                                                               | `確かめる処理を持つファイルは、すべて集計に入る`、`代表: firebase-functions/src/index.ts`、`代表: firebase-functions/src/agentApi/operations/index.ts` |
| 2   | `"!firebase-functions/src/**/__tests__/**",` を消す                                                                          | `__tests__ の中の補助のファイルは集計に入らない`                                                                                                       |
| 3   | 一覧から `"firebase-functions/src/bugReport/types.ts",` を消す                                                               | `確かめる処理を持たないファイルは、すべて集計から外れる`、`代表: firebase-functions/src/bugReport/types.ts`                                            |
| 4   | 一覧に `"firebase-functions/src/agentApi/operations/index.ts",` を足す                                                       | `確かめる処理を持つファイルは、すべて集計に入る`、`除外の一覧の各パスは実在し`、`代表: firebase-functions/src/agentApi/operations/index.ts`            |
| 5   | `hasNoTestableCode` の `statement.moduleSpecifier !== undefined` を `false` にする                                           | `再エクスポート だけなら`（helpers）、`除外の一覧の各パスは実在し`、`確かめる処理を持つファイルは、すべて集計に入る`                                   |
| 6   | `listSourceFiles` の `entry.name.endsWith(".ts")` を `entry.name.endsWith(".tsx")` にする（例外を出さずに列挙が 0 件になる） | `前提: 列挙したファイルが 100 件以上あり`、`除外の一覧の各パスは実在し`                                                                                |

変異 6 では、ケース 1・2（すべて集計に入る・すべて外れる）は 0 件の配列に対して何も確かめずに通る。これが前提のケースの要る理由で、通ることも確かめる。

失敗のメッセージを読み、狙った it の `expect` の行で、変異に対応するパスが出て落ちたこと（例: 変異 3 は `firebase-functions/src/bugReport/types.ts`、変異 4 は `firebase-functions/src/agentApi/operations/index.ts`、変異 6 は一覧の 17 件）を確かめる。import の失敗や別の例外で落ちたものは狙いどおりとしない。書き戻した後は毎回 `TZ=Asia/Tokyo npx jest src/__tests__/jestCoverageConfig` が PASS することを確かめる。

Expected: 6 つとも狙った it で FAIL。通ってしまう変異があれば、テストを直してから次へ進む。

- [x] **Step 2: 完了条件を確かめる**

Run: `/usr/bin/time -p npm run test:ci > /private/tmp/claude-501/s/323146816349/scratchpad/impl40/testci-after.log 2>&1; grep -c 'Failed to collect coverage' /private/tmp/claude-501/s/323146816349/scratchpad/impl40/testci-after.log`

テキストの表はディレクトリの下にファイル名だけを並べるので、除外したファイルが出ないことは `coverage/coverage-final.json` のキーで確かめる:

Run: `node -e 'const path=require("path");const k=Object.keys(require("./coverage/coverage-final.json")).map(f=>path.relative(process.cwd(),f)).filter(f=>f.startsWith("firebase-functions/"));const x=require("fs").readFileSync("jest.config.ts","utf8").match(/"firebase-functions\/src\/[^"]+\.ts"/g).map(q=>q.slice(1,-1)).filter(f=>!f.includes("*"));console.log(k.length, x.length, k.filter(f=>x.includes(f)))'`
Expected: 成功。`Failed to collect coverage` は 0 件。表に `firebase-functions/src` の下のファイル（例: `agentApi.ts`、`createScrumBoardItem.ts`）が出る。json のキーは firebase-functions の下が 129 件（146 − 17）、除外の一覧は 17 件、そのうちキーに含まれるものは `[]`。Task 0 と比べた所要時間と、`All files` の Stmts・Branch・Funcs・Lines を、指標の名前を付けて控える。

- [x] **Step 3: 全体の検証**

Run: `npm run verify`
Expected: lint・型検査・テスト・本番ビルドがすべて成功する。

## 実装の結果

- 変異 1〜6 は、どれも全体の実行と `-t` の単独実行の両方で、狙った it だけが落ちた。失敗のメッセージには変異に対応するパスが出た。書き戻した後は毎回 27 件が PASS した。
- `npm run test:ci`（変更前 → 変更後）:
  - テスト: 7307 件 → 7334 件（すべて PASS）
  - 所要時間（`real`）: 747 秒 → 886 秒。変更前の測定は、変異の確認と同時に走ったので、差は目安にとどめる。CI は `npm test` でカバレッジを取らないので、CI の時間は変わらない。
  - `All files`: % Stmts 98.13 → 98.17、% Branch 96.49 → 96.57、% Funcs 96.44 → 96.55、% Lines 98.13 → 98.17
  - `Failed to collect coverage`: 0 件
  - `coverage-final.json` の firebase-functions の下のキー: 129 件。除外の一覧 17 件のうちキーに含まれるもの: なし
  - 表に出た未テストの例: `firebase-functions/src/agentApi/agentApi.ts`（% Lines 0）

## 実装の後に変わった点

Task 1・Task 2 のコード例と Task 3 の README の文例は、実装の前の形のまま残している。今の形は、テストファイルと `docs/03-testing/README.md` を正とする。

- ローカルレビュー第 1 周で、判定の関数のテストに「持つ」側の 3 件を足した（default の値と type の要素を持つ import、空の名前付きの import、出どころの無い export）。`if (clause.name) return false;` を消す変異、`bindings.elements.length > 0` を消す変異、出どころの無い export の条件を常に真にする変異が、それぞれ全体と `-t` の単独実行で落ちることを確かめた。
- 同じく、契約テストに前提のケース「`.ts` 以外のソース（`.mts`・`.cts`・`.d.ts`・`.js`・`.tsx`）が無い」を足した。`firebase-functions/src/zz.mts` を一時的に置くと落ちることを確かめ、消した。
- テストの件数は 27 件から 31 件になった。
- ローカルレビュー第 2 周で、`.ts` 以外のソースの前提を、`__tests__` を外して見る形にし、`.d.ts` の理由（列挙から抜けるのに集計に入る）を分けて書いた。上の「実装の結果」の件数（27 件、全体 7334 件）は第 1 周の前の値で、今は 31 件、全体 7338 件（`npm run verify:fast` で確かめた値）。
- 同じく第 2 周で、README の段落に、`.ts` 以外のソースや `.d.ts` を置いたときにも契約テストが落ちること、そのときは一覧ではなく `collectCoverageFrom` と契約テストの列挙を見直すことを足した。
- PR レビュー第 2 周で、`__tests__` の外のファイルを拡張子を問わず列挙する `listFilesOutsideTests` を道具に足し、`listSourceFiles` と前提のケースの両方から使う形にした（`__tests__` を除く決まりを 1 か所にする）。`__tests__` は rootDir からの相対パスで見るようにし、`listSourceFiles` の説明に `.d.ts` を除くことを書いた。
