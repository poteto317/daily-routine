# カード97 配信設定の実装計画

[設計](../specs/2026-12-19-deploy-config-design.md) に従い、L-7520、L-1734 に沿ってローカルの設定を直接検証する。

- [x] `tools/__tests__/deploymentConfig.test.ts` に hosting 不在と Functions source の除外行を検証する Jest テストを追加する。変更前に両方の失敗を確認する。
- [x] firebase.json から hosting だけを削除し、.vercelignore の functions/ を firebase-functions/ に置き換える。各設定と対応テストを同じコミットにする。
- [x] npm run verify で全テスト、lint、型チェック、ビルドを確認する。
