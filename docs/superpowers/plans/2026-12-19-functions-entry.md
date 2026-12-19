# Functions 起動テストの実装計画

[設計書](../specs/2026-12-19-functions-entry-design.md) に従い、Jest の Node 環境で本番の起動経路を検証する。型だけのファイルや本番設定には手を加えない。L-1710、L-1734、L-7520 に従い、SDK をモックし、呼び出しと結果を検証する。

- [x] `firebase-functions/src/__tests__/firebaseBootstrap.test.ts` を追加する。Admin SDK の getApps が空のときと既存アプリを返すときに jest.isolateModules で index を読み込む。初期化回数・取得順、setGlobalOptions と4つのファクトリの順、DB の同一性、公開名と戻り値を検証する。ここでは agentApi もファクトリとして差し替える。
- [x] `firebase-functions/src/agentApi/__tests__/agentApi.test.ts` を追加する。実際の agentApi(fake.db) に対し onRequest で地域とハンドラを捕捉する。Date.now を固定し GET /budget/categories で期限直前は200とカテゴリ一覧、lastUsedAt のサーバー時刻、期限一致は401と未更新を検証する。既存の createFakeFirestore を使い時計を復元する。
- [x] npm test -- --runInBand --coverage で上記2件に絞り、設計の3ファイルで行カバレッジ100%を確認する。全テスト、lint、typecheck、typecheck:functions、build を実行する。起動、API、文書を別コミットにする。
