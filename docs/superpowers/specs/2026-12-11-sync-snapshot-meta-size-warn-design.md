# 設計: 同期履歴のメタのみ取得とアップロードサイズ警告

かんばん: [#58](https://scrum-board-ajs5phscdq-an.a.run.app/items/58?project=8)  
切り出し: [#89](https://scrum-board-ajs5phscdq-an.a.run.app/items/89?project=8) データ種別ごとのドキュメント分割

## 背景

手動アップロードは `users/{uid}` へ全量書き込み、同内容を `syncSnapshots` にも複製する。履歴一覧は本文付き全件取得のうえ 5 件超過分を削除する。サイズ計測が無く、Firestore 1 MiB 上限に近づいても警告がない。

## 決めたこと（推奨案を採用）

1. **(a) 履歴一覧はアプリにメタのみ**: Web SDK に query `select` が無いため、本文を `syncSnapshots/{id}/payload/main` に分離する。`listSnapshotsNewestFirst` / `getSyncSnapshots` の返り値は `SyncSnapshotMeta`（`id` / `uploadedAt` / `deviceId`）のみ。
2. **移行中の親 `data` 二重書き**: 旧クライアントが `nextLatest.data` で昇格するため、新規保存は親にも `data` を書く（Functions も同じ）。Firestore 一覧の転送削減は、旧クライアント退役後に親の `data` を外して完了する。
3. **本文が要る経路**: `readSnapshot` は全文（payload 優先、無ければ親 `data`）。復元と最新削除後の昇格は **必ず `readSnapshot`**。昇格は **最新反映のあと** に削除。唯一件削除は **`users/{uid}` を先に消す**。
4. **型**: 一覧は `SyncSnapshotMeta`。本文付きは `SyncSnapshot`（`data` 必須）。無い本文で復元／昇格しようとしたら失敗。
5. **(b) サイズ警告（手動 upload のみ）**: `prepareUploadData` のあと、`isSyncing: true` と `withSyncTimeout` の書き込みより前に `confirmLargeSyncUploadOrThrow`。`SYNC_UPLOAD_WARN_BYTES = 786432` 以上なら `window.confirm`。キャンセルは成功扱いしない（L-001）。`initialSync` / `syncLatestData` は警告しない。
6. **やらないこと**: ドキュメント分割（#89）。`watchRemote` の変更。

## 要件

| ID | 要件 |
| --- | --- |
| R1 | 新規作成は `payload/main` に本文。移行中は親にも `data`。アプリ一覧の返り値に `data` 無し。旧形式は `readSnapshot` がフォールバック |
| R2 | `readSnapshot` は全文。復元と昇格は `readSnapshot`。昇格は最新反映後に削除 |
| R3 | 一覧 UI は `id` / `uploadedAt` / `deviceId` のみ |
| R4 | 手動 `uploadToFirestore` のみ: UTF-8 ≥ **786432** で confirm（書き込み・`isSyncing` の前）。キャンセルは成功扱いにしない |
| R5 | `FIRESTORE_DOC_MAX_BYTES = 1048576`。警告閾値のテスト期待は **786432** リテラルのみ（式から作らない） |
| R6 | #89 は本カード外 |

## 完了条件

履歴一覧の読み取りが本文を含まない。上限に近いときに警告が出る。

## 知見

- L-187: select フィールド名・786432 はリテラル期待
