# カード95 依存更新の実装計画

[設計](../specs/2026-12-19-dependency-audit-design.md) に基づき、Node 24 と npm 11 で検証する。L-1599、L-1830 を適用する。

- [x] 5件の PR 差分を git apply --check で確認し、重複する license 行を除いて取り込む。ルートの残る minimatch 11.0.8 と cross-spawn 7.0.6 にも同じ配布元と integrity で 11.0.10、7.1.2 を適用する。ルートと Functions のロック更新を分ける。
- [x] firebase-functions/package.json の ESLint 関連5依存と lint、.eslintrc.js、firebase.json の lint 呼び出しを除去する。npm install --package-lock-only --ignore-scripts で Functions のロックを同期し、git diff --merge-base origin/main で不要な更新がないか確認する。
- [x] 両方の npm ci、npm audit と npm audit --omit=dev、npm run verify、npm run verify:icons、npm run test:e2e、npm --prefix firebase-functions run build を実行する。対象警告が消え、ビルドとテストが通ることを確認する。
