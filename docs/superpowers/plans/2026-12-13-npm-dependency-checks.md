# 依存の既知の脆弱性を定期確認する 実装プラン

設計書: docs/superpowers/specs/2026-12-13-npm-dependency-checks-design.md

## Task 1: 更新設定と文書

- [ ] Step 1: `src/__tests__/dependabotNpm.contract.test.ts` を新規作成し、`npx jest src/__tests__/dependabotNpm` で 2 件とも失敗することを確認する。

```ts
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
```

- [ ] Step 2: `.github/dependabot.yml` を次の内容にする。

```yaml
# 依存の更新は PR で受け取る。
# CI の GitHub Actions はコミット SHA で固定しているため、版の更新もここで行う。
version: 2
updates:
  - package-ecosystem: "github-actions"
    directory: "/"
    schedule:
      interval: "monthly"
    commit-message:
      prefix: "chore(ci)"

  - package-ecosystem: "npm"
    directory: "/"
    schedule:
      interval: "monthly"
    groups:
      npm-minor-patch:
        update-types: ["minor", "patch"]
    commit-message:
      prefix: "build(deps)"

  - package-ecosystem: "npm"
    directory: "/firebase-functions"
    schedule:
      interval: "monthly"
    groups:
      npm-minor-patch:
        update-types: ["minor", "patch"]
    commit-message:
      prefix: "build(deps)"
```

- [ ] Step 3: `docs/02-development/github-actions-guide.md` を直し、`npx prettier --write` を掛ける。
  - ファイル構成の図の `dependabot.yml` の説明と、役割表の同じ行を「Action と npm の依存の更新」と分かる記述にする。
  - 「今後の拡張案」の表の「依存パッケージ更新」の行を消す。
  - 「外部 Action のコミット SHA 固定」の節の直後の `---` の後に次の節を足し、節の末尾にも `---` を置く。

```markdown
## 依存の定期確認

`.github/dependabot.yml` により、ルートと `firebase-functions/` の npm の依存は月に 1 回確認され、更新の PR が作られる。minor と patch はディレクトリごとに 1 つの PR にまとまる。脆弱性のセキュリティ更新は、リポジトリ設定により個別の PR で随時作られる。

- 定期更新の PR は、項目ごとに 5 件が開いていると新しく作られない（セキュリティ更新は別枠）。取り込まないものは閉じる。
- 定期更新の対象は直接の依存。推移的な依存と `overrides` で固定した版は、`npm audit`（2 つのディレクトリ）と Dependabot の警告で気付く（セキュリティ更新の PR が作られないことがある）。
- `npm audit` は、月次の更新 PR を扱うときに実行する。
- 取り込み前の `npm ci` は依存の `preinstall` / `postinstall` などを手元で実行し、続く `npm run verify` などは依存のコードも実行する。実行する前に、PR のブランチで `git diff -U6 origin/main...HEAD -- package-lock.json firebase-functions/package-lock.json` を見て、新しく増えた依存と、`"hasInstallScript": true` の付いた依存の追加や版の変更を確かめる。心当たりのないものがあれば実行せず、公開元と変更内容を調べる。
- GitHub Actions が無効な間は CI が走らない。取り込む前に、PR のブランチで `npm ci`、`npm ci --prefix firebase-functions`、`npm run verify`、`npm run verify:icons`、`npm run test:e2e` を実行する。Node は `.nvmrc` の版を使う。Playwright を更新する PR では `npx playwright install chromium` も実行する。
- 組の依存（react と react-dom、next と eslint-config-next など）の major は依存ごとに別の PR で作られるため、1 つのブランチにまとめて 1 つの PR にしてから取り込み、`--legacy-peer-deps` を足して通さない。`firebase-functions/.npmrc` は `legacy-peer-deps=true` のため、版の整合は別に確かめる。
```

- [ ] Step 4: `npx jest src/__tests__/dependabotNpm src/__tests__/ciActionsPinned` で 4 件成功することを確かめ、`npm test && npm run lint && npm run typecheck && npm run build` を通す。
