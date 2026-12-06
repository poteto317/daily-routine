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
    [
      "default の値と type の要素を持つ import",
      'import A, { type B } from "./a";\nexport type C = B;',
    ],
    ["空の named import（読み込んだ先の処理が動く）", 'import {} from "./a";'],
    ["出どころの無い export", "export {};"],
  ])("%s があれば、確かめる処理を持つ", (_label, source) => {
    expect(hasNoTestableCode(source)).toBe(false);
  });
});
