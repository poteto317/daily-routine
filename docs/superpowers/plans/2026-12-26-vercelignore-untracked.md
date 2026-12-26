# Vercel への配布で管理外のファイルを送らない 実装プラン

**目的:** 作業フォルダから配布しても、git の管理外のファイルを Vercel へ送らない。設計書は `docs/superpowers/specs/2026-12-26-vercelignore-untracked-design.md`。

**気をつける知見:** L-1050（手元の秘密や生成物がビルドの入力に混ざる）、L-203（実装を変えて説明が古いまま残る）、L-175（テストが狙いどおりの理由で落ちるかを確かめる）

## Task 1: テストと除外

- [ ] `tools/__tests__/deploymentConfig.test.ts` に、空行とコメントを除いてルールを読む `readRules` を足す。
- [ ] 次の 3 つのテストを足す。最初の 2 つは、`.vercelignore` を変える前に失敗することを見る。3 つ目は、除外を足した後に `!*.pem` を仮に足して失敗することを見る。
  - `.gitignore` の全ルールが、順番まで同じで `.vercelignore` にある。
  - `.claude/` と `.superpowers/` が `.vercelignore` にある。
  - 「!」のルールが、2 つのファイルで同じ。
- [ ] `.vercelignore` に、`.claude/`・`.superpowers/` と、`.gitignore` の全ルールを同じ順で足す。`.env.local` の行は消す。テストが通ることを見る。
- [ ] `.gitignore` に仮のルールを足すとテストが失敗することを確かめ、元に戻す。

## Task 2: 対象の確認と検証

- [ ] 変更と文書をコミットしてから、`vercel deploy --dry --json --prod` の対象を、`git ls-files` と変更前の一覧に突き合わせ、受け入れ条件の最初の 2 つを確かめる。
- [ ] `npm run verify` に含まれる検査をすべて実行する（独立した検査は並行してよい）。
