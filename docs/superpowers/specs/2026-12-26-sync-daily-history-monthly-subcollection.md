# 設計書: 同期データ `dailyHistory` の月別サブコレクション分離とサイズ超過エラー明確化（#147）

## 1. 背景と原因

- カード: https://scrum-board-ajs5phscdq-an.a.run.app/items/147?project=8 （「アップロードができない」）
- 症状: 手動アップロード時に「同期データのサイズが上限の約75%以上です。このままアップロードしますか？」の確認後に「同期に失敗しました。」となる。
- 本番 Firestore 実測（プレーン JSON 換算）:
  - `users/{uid}` 全体: **1,056,448 バイト**（Firestore 1 ドキュメント上限 1 MiB = 1,048,576 バイトの **100.8%**）
  - 内訳: `dailyHistory`（228 日分）だけで **849 KB（80.4%）**、それ以外の全フィールド合計は **約 207 KB（上限の 20%）**。
  - `firebase-functions`（`agentApi` 等）は `dailyHistory` を参照していない。
- そのため 75% 警告で OK を押しても Firestore 側の上限超過で書き込みが拒否され、一般的なエラー文言になっていた。

## 2. 目的と範囲

### 対象（案A）
1. `dailyHistory` を月別サブコレクションへ分離し、`users/{uid}`・`syncSnapshots/{id}`・`syncSnapshots/{id}/payload/main` の各単一ドキュメントから `dailyHistory` を外す。
2. 新設する 2 つのサブコレクションを `firestore.rules` に追加する（`firestore-rules-author` サブエージェントへ委譲）。
3. 既存の旧形式（親ドキュメントに `dailyHistory` を持つデータ）および `agentApi` 由来スナップショットの読み込み互換性を保つ。
4. `uploadSize.ts` の計測対象を「分割後の最大単一ドキュメントサイズ」に変更する（警告閾値 `SYNC_UPLOAD_WARN_BYTES = 786_432` は不変）。
5. Firestore のサイズ超過エラー（`invalid-argument` かつ最大サイズ系メッセージ）を分かりやすい日本語メッセージへ変換する。

### 非対象
- 本番環境へのデプロイ（`firebase deploy --only firestore:rules` は完了報告で案内するのみ）。
- `dailyHistory` 以外のフィールドのドキュメント分割（#89 相当）。
- `dailyHistory` データの自動削除・間引き。
- `firebase-functions`（`agentApi`）の仕様変更（`dailyHistory` を読まないため変更不要）。

## 3. 決めたこと

### 3.1 Firestore 保存形
- 最新の同期データ:
  - `users/{uid}`: `dailyHistory` を含めず、`dailyHistoryMonths: string[]`（昇順一意）を持つ。
  - `users/{uid}/dailyHistory/{monthKey}`: `{ entries: Record<string, DailyHistory> }`
- 同期履歴スナップショット:
  - `users/{uid}/syncSnapshots/{snapshotId}`: `id`, `uploadedAt`, `deviceId`, `data`（`dailyHistory` を除く）, `dailyHistoryMonths: string[]`, `updatedAt`
  - `users/{uid}/syncSnapshots/{snapshotId}/payload/main`: `{ data, dailyHistoryMonths: string[] }`（`data` は `dailyHistory` を除く）
  - `users/{uid}/syncSnapshots/{snapshotId}/dailyHistory/{monthKey}`: `{ entries: Record<string, DailyHistory> }`
- 月キー規則（`monthKeyOfDate`）:
  - `/^\d{4}-\d{2}-/` に一致する日付キーは先頭 7 文字（`YYYY-MM`）。
  - それ以外のキーは `"other"`。
- スナップショット削除時の月キー取得方法:
  - `deleteSnapshot(userId, snapshotId, dailyHistoryMonths?)` / `deleteSnapshotDirectly(userId, snapshotId, dailyHistoryMonths?)`: 呼び出し元（`pruneSyncSnapshots` / `deleteSyncSnapshot`）が `listSnapshotsNewestFirst` で得た `SyncSnapshotMeta.dailyHistoryMonths` を渡す。`undefined` の場合は親文書を読まず `syncSnapshots/{id}/dailyHistory` の削除を行わない（旧形式）。
  - `deleteSnapshotAndPromoteNext(userId, target, next, signal)`: トランザクション内で `users/{uid}` を読み、`latestMonths`（`parseStoredMonthKeys(latest.data().dailyHistoryMonths)` が `kind === "valid"` なら `months`、それ以外は `[]`。削除経路では破損メタで削除が止まらないようにする）を取得する。
    - 日時が `target.uploadedAt` と一致する場合:
      - `next` があり `next.data.dailyHistory !== undefined` のとき: `next.data` を分割して `users/{uid}` と `users/{uid}/dailyHistory/{month}` を書き、`latestMonths` のうち新しい月に含まれない旧月を削除する。
      - `next` があり `next.data.dailyHistory === undefined` のとき（`agentApi` 由来など）: `users/{uid}` は `dailyHistory` を含めず既存の `latestMonths` をそのまま保持し、`users/{uid}/dailyHistory/{month}` には触れない。
      - `next === null` のとき: `users/{uid}` と `latestMonths` の各 `users/{uid}/dailyHistory/{month}` をすべて削除する。
    - 日時が不一致（他端末更新後）でも、`target.dailyHistoryMonths` の各 `syncSnapshots/{target.id}/dailyHistory/{month}` と `target` 本体は削除する。

### 3.2 互換性と fail-closed（L-7530 / L-001 / L-002）
- **二重書きしない理由と旧クライアント移行リスク（L-7530）**:
  - 既に `users/{uid}` が 1,056,448 バイトで 1 MiB を超過しているため、親ドキュメントへの `dailyHistory` 二重書きは物理的に不可。
  - そのため本 PR は **新パスと `firestore.rules` を同一 PR で出し、本番反映時は `firebase deploy --only firestore:rules` を Web 公開前に実行する**。
  - 旧クライアントを開いたままの端末が同期・昇格すると新形式の `dailyHistory` を読めないため、公開後は全端末を再読み込み／更新してから同期する運用とする。
- **`dailyHistoryMonths` の「欠落」と「不正値」の区別（L-002）**:
  - `raw.dailyHistoryMonths === undefined`（キー欠落）のみ旧形式として扱う。
  - キーが存在するが配列でない・非文字列・空文字・`/` を含む要素がある場合は、旧形式扱いせず明示的に破損（エラー）として扱う。
- **旧形式の読み込み（ダウンロード・スナップショット復元）**:
  - `dailyHistoryMonths` が未定義（旧形式）の場合は、従来どおり `raw.dailyHistory` を含むドキュメント全体をそのまま返す。
- **新形式のダウンロード（`download.ts`）**:
  - `dailyHistoryMonths` が空配列なら `dailyHistory: {}` を設定する。
  - 非空なら `getDocsFromServer(getLatestDailyHistoryCollectionRef(userId))` を読み、`signal.throwIfAborted()` と `hasPendingWrites` を確認したうえで `mergeDailyHistoryDocs(months, docs)` でマージする。
  - 1 ヶ月でも欠損している場合（`mergeDailyHistoryDocs` が `null`）は `{}` にフォールバックせず `FirebaseError(texts.syncError.downloadFailed, "daily-history-incomplete")` を投げる。
- **新形式のスナップショット復元（`readSnapshot`）**:
  - `dailyHistoryMonths` は `payload/main` のトップレベルを優先して `parseStoredMonthKeys` で読み、無ければ親メタ（`syncSnapshots/{id}`）のトップレベルを読む。
  - `dailyHistoryMonths` が空配列なら `dailyHistory: {}` を設定する。
  - 非空なら `getDocsFromServer(getSnapshotDailyHistoryCollectionRef(userId, snapshotId))` を読む。
  - `monthSnap.empty` の場合（`agentApi` が親の `dailyHistoryMonths` を維持したまま書き換えたスナップショット等）は `dailyHistory` を `undefined` のまま返し、ローカルの `dailyHistory` を上書き消去しない。
  - 1 ヶ月以上あるが `expectedMonths` の一部が欠損している場合は例外（`FirebaseError(texts.syncError.downloadFailed, "daily-history-incomplete")`）を投げる。
  - 全月揃っていればマージして返す。
- **`agentApi` 由来スナップショットとの契約（変更しない前提）**:
  - `firebase-functions/src/agentApi/syncConstants.ts` の `META_KEYS` は今回変更しない。`agentApi` の `cold` / `payloadBase` 経路が新形式 `users/{uid}` を基に書くと、トップレベルに `dailyHistoryMonths` が付かず `data.dailyHistoryMonths` に入る。`readSnapshot` はトップレベルのみ参照するため、このケースは `dailyHistory` が `undefined` の旧形式扱いとなり、復元時もローカルの `dailyHistory` を上書きせず維持する。
- **セキュリティルール（L-7531）**:
  - `users/{userId}/dailyHistory/{monthKey}` と `users/{userId}/syncSnapshots/{snapshotId}/dailyHistory/{monthKey}` の両方に `allow read, write: if request.auth != null && request.auth.uid == userId;` を追加する（`firestore-rules-author` サブエージェントへ委譲）。

### 3.3 アップロードサイズ計測とエラー文言（L-187）
- `uploadSize.ts`:
  - `measureSyncUploadBytes(syncData)` は、`syncData.dailyHistory` が存在する場合に分割後の `baseDoc`（`dailyHistory` を除き `dailyHistoryMonths` を付けた JSON）と各月の `{ entries }` のうち **最大の単一ドキュメントの UTF-8 バイト数** を返す。
  - `syncData.dailyHistory` が `undefined` の場合（既存単体テストなど）は、従来どおり `JSON.stringify(syncData)` の UTF-8 バイト数を返す。
  - `SYNC_UPLOAD_WARN_BYTES = 786_432` は変更しない（リテラルテスト維持）。
- `locales/ja.json`:
  - `syncError.documentTooLarge`: `"同期データのサイズが上限を超えているためアップロードできません"` を追加。
- `uploadError.ts`:
  - `code === "invalid-argument"` かつ `message` が `/maximum size|1,?048,?576/i` に一致する場合、`documentTooLarge` のエラーへ変換する。

### 3.4 ファイル構成
- 変更: `firestore.rules`（`firestore-rules-author` へ委譲）
- 新規: `src/features/sync/sync/dailyHistoryFormat.ts`（純粋な分割・検証・結合）
- 新規: `src/features/sync/sync/dailyHistoryRefs.ts`（Firestore 参照構築と共通の月別読み込み）
- 新規: `src/features/sync/__tests__/dailyHistoryFormat.test.ts`
- 変更: `src/features/sync/sync/types.ts`（`SyncSnapshotMeta` に `dailyHistoryMonths?: string[]`、`SyncSnapshot.data` を `Partial<SyncPayload>` 相当で `dailyHistory` 欠落を許容）
- 変更: `src/features/sync/sync/snapshotStore.ts`（契約コメント更新含む）
- 変更: `src/features/sync/sync/snapshots.ts`（`pruneSyncSnapshots` / `deleteSyncSnapshot` から `dailyHistoryMonths` を渡す）
- 変更: `src/features/sync/sync/download.ts`
- 変更: `src/features/sync/sync/uploadSize.ts`
- 変更: `src/features/sync/sync/uploadError.ts`
- 変更: `src/features/sync/locales/ja.json`
- 変更（テスト）: `uploadSize.test.ts`, `uploadError.test.ts`, `sync.upload.test.ts`, `sync.download.test.ts`, `snapshots.test.ts`, `snapshots.edgeCases.test.ts`, `snapshotRoundTrip.integration.test.ts`, `sync.test.utils.ts`

## 4. 検証・受け入れ条件
- 228 日分相当（約 850 KB）の `dailyHistory` を持つ同期データでも、分割後の最大単一ドキュメントサイズが 786,432 バイト未満に収まり、警告なしで 1 トランザクションでアップロードできること。
- ダウンロードおよびスナップショット復元で全月の `dailyHistory` が欠落なく復元されること（空の新端末からの復元・旧形式からの復元を含む）。
- 旧形式（`dailyHistoryMonths` 欠落）が従来どおり読み込めること。キーが存在して不正値（非配列・空文字・`/` 含有など）の場合は旧形式扱いせずエラーになること。
- `dailyHistoryMonths` が非空なのに月別ドキュメントが欠損している場合、空で上書きせずエラーになること（スナップショットで `monthSnap.empty` のときは `dailyHistory` を `undefined` で維持し、`saveSyncDataToLocal` 時に既存ローカルの `dailyHistory` が保持されること）。
- `readSnapshot` の参照優先順（`payload/main` トップレベル > 親メタ トップレベル、`data.dailyHistoryMonths` は見ないこと）と 3 分岐（`[]` → `{}`、`monthSnap.empty` → `undefined`、一部欠損 → `daily-history-incomplete`）をテストで固定すること。
- `monthKeyOfDate` の `/^\d{4}-\d{2}-/` 一致と `"other"` 分岐をテストで固定すること。
- 不要になった旧月がアップロード時・昇格時・全削除時に削除され、`deleteSnapshotAndPromoteNext` の日時不一致時でも `target` 本体と `target` 月別文書を削除し、`next.data.dailyHistory === undefined` 時は既存 `latestMonths` を維持すること。
- `uploadSize.ts` で `baseDoc` が最大のケースと特定月が最大のケースの両方をテストし、`SYNC_UPLOAD_WARN_BYTES` は `786432` リテラルのまま固定すること。
- `uploadError.ts` でサイズ超過の `invalid-argument` が `documentTooLarge` になり、`code` のみ一致／メッセージのみ一致の負例は変換されないこと。
- 新設 2 サブコレクションの `firestore.rules`（本人許可・他ユーザー/未認証拒否）が同一 PR に含まれ、エミュレータまたはルール検証で確認されていること（可能であれば `tools/firestore/` テストで検証）。
- `npm test -- src/features/sync`、`npm run lint`、`npm run typecheck`、`npm run typecheck:functions` がすべてエラー 0 で通ること。
