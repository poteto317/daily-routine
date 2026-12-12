/**
 * @jest-environment node
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const githubDir = path.join(process.cwd(), ".github");
const workflowsDir = path.join(githubDir, "workflows");

/** コメント行を除き、uses のキーを含む行。想定外の書き方も拾う */
const usesLines = (): string[] =>
  readdirSync(workflowsDir)
    .filter((name) => /\.ya?ml$/.test(name))
    .flatMap((name) =>
      readFileSync(path.join(workflowsDir, name), "utf8").split("\n"),
    )
    .filter((line) => !/^\s*#/.test(line))
    .filter((line) => /(^|[\s{,])["']?uses["']?\s*:/.test(line));

const allowedUses =
  /^\s*(?:-\s+)?uses:\s*(?:\.\/\S+|[^@\s]+@[0-9a-f]{40} # v\d+\.\d+\.\d+)\s*$/;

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
});
