/**
 * @jest-environment node
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const githubDir = path.join(process.cwd(), ".github");
const workflowsDir = path.join(githubDir, "workflows");

const workflowTexts = (): string[] =>
  readdirSync(workflowsDir)
    .filter((name) => /\.ya?ml$/.test(name))
    .map((name) => readFileSync(path.join(workflowsDir, name), "utf8"));

/** コメント行を除き、uses のキーを含む行。想定外の書き方も拾う */
const usesLines = (): string[] =>
  workflowTexts()
    .flatMap((text) => text.split("\n"))
    .filter((line) => !/^\s*#/.test(line))
    .filter((line) => /(^|[\s{,])["']?uses["']?\s*:/.test(line));

const allowedUses =
  /^\s*(?:-\s+)?uses:\s*(?:\.\/\S+|[^@\s]+@[0-9a-f]{40} # v\d+\.\d+\.\d+)\s*$/;

/** checkout のステップ。ステップの先頭以下の深さに戻る行で打ち切る */
const checkoutSteps = (text: string): string[][] => {
  const lines = text.split("\n").filter((line) => !/^\s*(#|$)/.test(line));
  const indent = (line: string) => line.length - line.trimStart().length;
  return lines.flatMap((line, at) => {
    if (!/uses:\s*actions\/checkout@/.test(line)) return [];
    let start = at;
    while (start > 0 && !/^\s*-\s/.test(lines[start])) start--;
    const end = lines.findIndex(
      (next, i) => i > start && indent(next) <= indent(lines[start]),
    );
    return [lines.slice(start, end === -1 ? undefined : end)];
  });
};

/** with: の直下に persist-credentials: false があるか */
const dropsCredentials = (step: string[]): boolean => {
  const pad = " ".repeat(step[0].indexOf("-") + 2);
  const at = step.findIndex((line) => line === `${pad}with:`);
  if (at === -1) return false;
  const rest = step.slice(at + 1);
  const end = rest.findIndex((line) => !line.startsWith(`${pad} `));
  return rest
    .slice(0, end === -1 ? undefined : end)
    .includes(`${pad}  persist-credentials: false`);
};

describe("CI の外部 Action", () => {
  it("すべてコミット SHA と版の注記で参照する", () => {
    const lines = usesLines();
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.filter((line) => !allowedUses.test(line))).toEqual([]);
  });

  it("Dependabot で更新する", () => {
    const file = path.join(githubDir, "dependabot.yml");
    expect(existsSync(file)).toBe(true);
    expect(readFileSync(file, "utf8")).toMatch(
      /^\s*-\s*package-ecosystem:\s*"?github-actions"?\s*$/m,
    );
  });

  it("checkout は認証情報を作業コピーに残さない", () => {
    const steps = workflowTexts().flatMap(checkoutSteps);
    expect(steps.length).toBeGreaterThan(0);
    expect(steps.filter((step) => !dropsCredentials(step))).toEqual([]);
  });

  it.each([
    [
      "ブロック文字列の中の指定",
      [
        "      - uses: actions/checkout@x",
        "        with:",
        "          ref: |",
        "            persist-credentials: false",
      ],
    ],
    [
      "次のジョブの指定",
      [
        "      - uses: actions/checkout@x",
        "  call:",
        "    uses: ./.github/workflows/a.yml",
        "    with:",
        "      persist-credentials: false",
      ],
    ],
  ])("%sは checkout の指定と認めない", (_, lines) => {
    expect(checkoutSteps(lines.join("\n")).map(dropsCredentials)).toEqual([
      false,
    ]);
  });
});
