/**
 * @jest-environment node
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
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

// 既存の契約テストは process.cwd() を起点にするが、ここは設定ファイルの import と同じく
// このファイルの位置から辿り、実行する場所に依らずリポジトリのルートを指す
const ROOT_DIR = join(__dirname, "..", "..");
const FUNCTIONS_SRC = "firebase-functions/src";

const isCollected = globsToMatcher(config.collectCoverageFrom ?? []);
const functionsFiles = listSourceFiles(ROOT_DIR, FUNCTIONS_SRC);
const readSource = (file: string) =>
  readFileSync(join(ROOT_DIR, file), "utf-8");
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

  // .mts・.cts・.js・.tsx は集計の glob と列挙の両方から抜け、.d.ts は列挙から抜けるのに集計に入る。
  // どちらも契約のケースで確かめられなくなるので、置いたら collectCoverageFrom と列挙を合わせて見直す
  it("前提: __tests__ の外に .ts 以外のソース（.mts・.cts・.js・.tsx）と .d.ts が無い", () => {
    const others = readdirSync(join(ROOT_DIR, FUNCTIONS_SRC), {
      recursive: true,
      encoding: "utf-8",
    })
      .map((file) => file.split(sep).join("/"))
      .filter((file) => !file.split("/").includes("__tests__"))
      .filter((file) => /\.(mts|cts|d\.ts|js|tsx)$/.test(file));
    expect(others).toEqual([]);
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
