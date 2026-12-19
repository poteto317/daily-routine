# カード97 配信設定の整理

Vercel で配信するため firebase.json から .next を公開する hosting 全体を外す。Functions、エミュレータ、Firestore と Storage のルール設定は維持する。.vercelignore の古い functions/ だけを実際の firebase-functions/ に置き換える。

## 決めたこと

L-7520、L-1734 に従い、ローカルの契約テストで JSON の hosting 不在と Functions の source に対応した除外行を確認する。既存のビルド、ルールのテストも実行する。既存の公開状態の変更や外部へのデプロイは行わない。
