# 設計: 同期履歴のメタのみ取得とアップロードサイズ警告

かんばん: [#58](https://scrum-board-ajs5phscdq-an.a.run.app/items/58?project=8)  
切り出し: [#89](https://scrum-board-ajs5phscdq-an.a.run.app/items/89?project=8) データ種別ごとのドキュメント分割

## 背景

手動アップロードは `users/{uid}` へ全量書き込み、同内容を `syncSnapshots` にも複製する。履歴一覧は本文付き全件取得のうえ 5 件超過分を削除する。サイズ計測が無く、Firestore 1 MiB 上限に近づいても警告がない。

## 決めたこと（推奨案を採用）

1. **(a) 履歴一覧はメタのみ**: Web SDK に query `select` が無いため、本文を `syncSnapshots/{id}/payload/main` に分離する。親ドキュメントは `uploadedAt`・`deviceId` のみ。`listSnapshotsNewestFirst` は親コレクションだけ読む（転送にも本文を含まない）。
2. **本文が要る経路**: `readSnapshot` は全文。`applySyncSnapshot` と、最新履歴削除後の `users/{uid}` 昇格は **必ず `readSnapshot` で本文を取る**。最新削除では **`deleteSnapshot` の前に** 次候補の `readSnapshot` を完了させる（取得失敗なら削除しない。L-038）。
3. **型**: `SyncSnapshot.data` を任意（`data?: SyncPayload`）。無い本文で復元／昇格しようとしたら失敗。
4. **(b) サイズ警告（手動 upload のみ）**: `uploadToFirestore` → `performUploadOperation` 内で、`setDoc` する直前の `syncData`（`updatedAt` なし）を `JSON.stringify` → `TextEncoder` UTF-8 で測る。`SYNC_UPLOAD_WARN_BYTES = 786432` 以上なら `window.confirm`。キャンセルは専用の結果（例: `cancelled: true` を返す／呼び出し側が成功 alert・`"uploaded"` にしない）で伝え、**未アップロードを成功扱いしない**（L-001）。`isSyncing` は解除。`initialSync` / `syncLatestData` は警告しない。
5. **やらないこと**: ドキュメント分割（#89）。`watchRemote` の変更。二重書き廃止。

## 要件

| ID | 要件 |
| --- | --- |
| R1 | 新規作成は親（メタ）と `payload/main`（本文）に分ける。`listSnapshotsNewestFirst` は親のみ取得し返り値に `data` 無し。旧形式（親に data）は `readSnapshot` がフォールバック |
| R2 | `readSnapshot` は全文。復元と最新削除の昇格は `readSnapshot`。昇格用の本文取得は **削除より前** |
| R3 | 一覧 UI は `id` / `uploadedAt` / `deviceId` のみ |
| R4 | 手動 `uploadToFirestore` のみ: UTF-8 ≥ **786432** で confirm。キャンセルは成功扱いにしない（設定の成功 alert・ヘッダー `"uploaded"` を出さない）。`isSyncing` 解除。OK なら従来どおり |
| R5 | `FIRESTORE_DOC_MAX_BYTES = 1048576`。警告閾値のテスト期待は **786432** リテラルのみ（式から作らない） |
| R6 | #89 は本カード外 |

## 完了条件

履歴一覧の読み取りが本文を含まない。上限に近いときに警告が出る。

## 知見

- L-187: select フィールド名・786432 はリテラル期待
