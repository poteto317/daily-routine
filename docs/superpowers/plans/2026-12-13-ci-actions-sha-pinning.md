# CI の外部 Action をコミット SHA に固定する 実装プラン

設計書: docs/superpowers/specs/2026-12-13-ci-actions-sha-pinning-design.md

## Task 1: 固定と更新設定

- [ ] Step 1: `src/__tests__/ciActionsPinned.contract.test.ts` を新規作成し、`npx jest src/__tests__/ciActionsPinned` で 2 件とも失敗することを確認する。

```ts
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
```

- [ ] Step 2: `.github/workflows/ci.yml` の 5 か所の `uses:` を、設計書の「決めたこと」1 の SHA と版の注記にする。他の行は変えない。
- [ ] Step 3: `.github/dependabot.yml` を次の内容で作る。

```yaml
# CI で使う GitHub Actions はコミット SHA で固定しているため、更新は PR で受け取る
version: 2
updates:
  - package-ecosystem: "github-actions"
    directory: "/"
    schedule:
      interval: "monthly"
    commit-message:
      prefix: "chore(ci)"
```

- [ ] Step 4: `docs/02-development/github-actions-guide.md` を設計書の「決めたこと」4 と「非対象・限界」の Dependabot の注意のとおりに直す（`prettier --write` は、変更前に整形済みの場合だけ掛ける）。
- [ ] Step 5: `npx jest src/__tests__/ciActionsPinned` で 2 件成功することを確かめ、`npm test && npm run lint && npm run typecheck && npm run build` を通す。
