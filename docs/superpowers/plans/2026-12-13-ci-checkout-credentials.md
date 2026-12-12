# CI の checkout で認証情報を残さない 実装プラン

設計書: docs/superpowers/specs/2026-12-13-ci-checkout-credentials-design.md

## Task 1: 指定の追加

- [ ] Step 1: `src/__tests__/ciActionsPinned.contract.test.ts` で、`usesLines` からワークフローの読み込みを `workflowTexts` に切り出す（`usesLines` は `workflowTexts().flatMap((text) => text.split("\n"))` で始める）。

```ts
const workflowTexts = (): string[] =>
  readdirSync(workflowsDir)
    .filter((name) => /\.ya?ml$/.test(name))
    .map((name) => readFileSync(path.join(workflowsDir, name), "utf8"));
```

次のうちヘルパー 2 つは `describe` の前に、テストは `describe` の末尾に足し、`npx jest src/__tests__/ciActionsPinned` で 1 件だけ失敗することを確認する。

```ts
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
```

- [ ] Step 2: `.github/workflows/ci.yml` の 2 か所の checkout に、`uses:` の行の直後へ次を足す（インデントは `uses:` に合わせる）。

```yaml
        with:
          persist-credentials: false
```

- [ ] Step 3: `docs/02-development/github-actions-guide.md` の「ステップ 1: チェックアウト」の例と e2e ジョブの例の checkout に同じ指定を足し、前者の説明に「`persist-credentials: false` で、`GITHUB_TOKEN` を作業コピーの git 設定に残さない（後続の依存のスクリプトから読ませない）。」の 1 行を足して、`npx prettier --write` を掛ける。
- [ ] Step 4: `npx jest src/__tests__/ciActionsPinned` が 5 件成功することを確かめる。`ci.yml` の checkout ステップの `persist-credentials: false` の行の後に `- id: x` / `uses: actions/checkout@<同じ SHA> # v4.4.0` のステップを指定なしで一時的に足すと失敗することを確かめて戻す。`npm test && npm run lint && npm run typecheck && npm run build` を通す。
