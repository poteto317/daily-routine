# 設計: 未参照 swe-worker の削除

かんばん: [#56](https://scrum-board-ajs5phscdq-an.a.run.app/items/56?project=8)

## 背景

`public/swe-worker-*.js` が git 管理下にある。`InjectManifest` の生成先は `public/sw.js` のみ（`next.config.ts`）。登録は `/sw.js` と `/firebase-messaging-sw.js`（`serviceWorkerRegistration.ts`）。`swe-worker` は未参照で、残ると任意 URL キャッシュの口になりうる。

## 決めたこと

1. `public/swe-worker-*.js` をリポジトリから削除する。
2. `.gitignore` に `public/swe-worker-*.js` を追加する（既存の `**/public/worker-*.js` は一致しない）。
3. `.prettierignore` の同パターンは残す。
4. `sw.js` / FCM SW / 登録コードは触らない（現状の 2 本の登録を維持）。

## 要件

| ID | 要件 |
| --- | --- |
| R1 | `git ls-files 'public/swe-worker-*'` が空 |
| R2 | `.gitignore` に `public/swe-worker-*.js` があり、`git check-ignore -v -- public/swe-worker-5c72df51bb1f6ee0.js` がその行を指す |
| R3 | `npm run build` 後も R1・R2 を満たす（生成されないことと gitignore の両方） |
| R4 | `/sw.js` と `/firebase-messaging-sw.js` の登録は維持 |

## 完了条件

削除と gitignore の両方。ビルド後も R1・R2。アプリの SW 登録に影響なし。
