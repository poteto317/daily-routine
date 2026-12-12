/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import path from "node:path";

/** コメント行と空行を除き、更新の設定ごとの区切りに分ける */
const updateBlocks = (): string[] =>
  readFileSync(path.join(process.cwd(), ".github", "dependabot.yml"), "utf8")
    .split("\n")
    .filter((line) => !/^\s*(#|$)/.test(line))
    .join("\n")
    .split(/^\s*-\s+(?=package-ecosystem:)/m)
    .slice(1);

// 区切り全体を比べる。上限 0 や ignore などの追加で更新が止まることを検出するため。
// 引用符などの書き方を変えた場合は、ここも合わせて直す。
const expectedBlock = (directory: string): string =>
  [
    'package-ecosystem: "npm"',
    `    directory: "${directory}"`,
    "    schedule:",
    '      interval: "monthly"',
    "    groups:",
    "      npm-minor-patch:",
    '        update-types: ["minor", "patch"]',
    "    commit-message:",
    '      prefix: "build(deps)"',
  ].join("\n");

describe("Dependabot の npm の定期更新", () => {
  it.each(["/", "/firebase-functions"])("%s を月次で確認する", (directory) => {
    const blocks = updateBlocks().filter(
      (block) =>
        block.startsWith('package-ecosystem: "npm"') &&
        block.includes(`directory: "${directory}"\n`),
    );
    expect(blocks.map((block) => block.trimEnd())).toEqual([
      expectedBlock(directory),
    ]);
  });
});
