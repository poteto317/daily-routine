# 検証ツールとE2Eの実装計画

[設計](../specs/2026-12-24-verification-tools-design.md) に沿い、次の独立した変更をテストと一緒に1件ずつコミットする。設計と計画は別コミットにまとめる。

1. e2e/fixtures.ts に初回遷移の登録処理を移し、8ファイルの beforeEach を置き換える。READMEを更新し、`CI=1 npx playwright test --list` の9ファイル19件の名前と順序を比較する。
2. tools/tailwind/shorthand-scan.mjs の文字列処理を抽出する。複数置換、元の行番号、空白、対象外拡張子、検査・修正時の書き込みを一時ファイルで確認し、`npm run tailwind:scan` で実ソースも検査する。
3. tools/verify-sw-precache.mjs に検査対象ディレクトリを渡せるようにする。重複除去後30件で合格、31件で不合格となる境界と、模擬ビルドで参照重複、欠落と容量を検証する。
4. tools/verify-csp-nonce.mjs の応答検査に取得関数を渡す。文書2件、版、ワーカー2件の順序、失敗理由の集約とHTTPエラー時の中断を確認する。
5. tools/compare-login-lcp.mjs で計測順とサンプル検証を切り出す。模擬計測でログイン12組・ホーム6組、交互順、ペア出力、同値、非有限値、非正値の扱いを確認する。

各ツールの変更時に `tools/__tests__` の対応する `.test.mjs` を `node --test` で実行する。最後に `node --test tools/__tests__/*.test.mjs`、`npm run verify`（本番ビルドと実サーバーのCSP、生成SWを含む）、`CI=1 npm run test:e2e`（Chromium）を実行し、保存・再読込・書き込み障害を含む全件の成功を確認する。
