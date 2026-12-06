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

/**
 * dir の下のファイルを、拡張子を問わず、`__tests__` を除いて、rootDir からの `/` 区切りの相対パスで返す。
 * `__tests__` は rootDir からの相対パスで見る（rootDir より上のディレクトリの名前に左右されない）
 */
export const listFilesOutsideTests = (rootDir: string, dir: string): string[] =>
  readdirSync(join(rootDir, dir), { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      relative(rootDir, join(entry.parentPath, entry.name))
        .split(sep)
        .join("/"),
    )
    .filter((file) => !file.split("/").includes("__tests__"))
    .sort();

/** dir の下の `.ts`（`.d.ts` を除く）を、`__tests__` を除いて、rootDir からの `/` 区切りの相対パスで返す */
export const listSourceFiles = (rootDir: string, dir: string): string[] =>
  listFilesOutsideTests(rootDir, dir).filter(
    (file) => file.endsWith(".ts") && !file.endsWith(".d.ts"),
  );
