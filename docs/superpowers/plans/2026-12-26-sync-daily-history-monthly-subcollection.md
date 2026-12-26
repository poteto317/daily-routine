# 実装プラン: 同期データ `dailyHistory` の月別サブコレクション分離とサイズ超過エラー明確化（#147）

- 設計書: `docs/superpowers/specs/2026-12-26-sync-daily-history-monthly-subcollection.md`
- 反映知見: L-7530（旧形式フォールバック・移行手順・`agentApi` 契約整合）、L-7531（新設 2 サブコレクションのルール追加と同一 PR 化・拒否検証）、L-001 / L-002（欠落 vs 不正値の区別・欠損時は fail-closed・`undefined` 時はローカル保持）、L-187（リテラル閾値・境界・負例・優先順位の固定）

## Task 1: `firestore.rules` 更新（`firestore-rules-author` へ委譲）
- **対象ファイル**: `firestore.rules`
- **内容**:
  - `match /users/{userId}` 配下に `match /dailyHistory/{monthKey}` を追加（`allow read, write: if request.auth != null && request.auth.uid == userId;`）。
  - `match /users/{userId}/syncSnapshots/{snapshotId}` 配下に `match /dailyHistory/{monthKey}` を追加（`allow read, write: if request.auth != null && request.auth.uid == userId;`）。
  - 既存ルールは変更しない。
  - 検証: 本環境に `firebase` CLI が無いためエミュレータ実行はスキップし、差分（括弧対応・パス・条件式 `request.auth != null && request.auth.uid == userId`）の静的確認を完了報告に明記する（可能なら `tools/firestore/` テストを参考にしつつ、`firebase` CLI 無し環境での制約を設計・報告に記録）。

## Task 2: 新規モジュール `dailyHistoryFormat.ts` / `dailyHistoryRefs.ts` と単体テスト（TDD）
- **対象ファイル**:
  - 新規: `src/features/sync/sync/dailyHistoryFormat.ts`（純粋な分割・検証・結合）
  - 新規: `src/features/sync/sync/dailyHistoryRefs.ts`（Firestore 参照構築と `readStoredMonthsOrThrow` / `readMergedDailyHistory`）
  - 新規: `src/features/sync/__tests__/dailyHistoryFormat.test.ts`
- **公開 API**:
  - `DAILY_HISTORY_SUBCOLLECTION = "dailyHistory"`
  - `DAILY_HISTORY_MONTHS_FIELD = "dailyHistoryMonths"`
  - `monthKeyOfDate(dateKey: string): string`（`/^\d{4}-\d{2}-/` なら `slice(0, 7)`、それ以外は `"other"`）
  - `splitDailyHistoryFromPayload(payload: Partial<SyncPayload>): { basePayload: Omit<Partial<SyncPayload>, "dailyHistory">; monthEntries: Map<string, Record<string, DailyHistory>>; months: string[] }`（`months` は昇順一意）
  - `parseStoredMonthKeys(raw: unknown): { kind: "missing" } | { kind: "valid"; months: string[] } | { kind: "invalid" }`（L-002: `raw === undefined` のみ `missing`、文字列配列かつ全要素が非空・`/` 非含有のとき `valid`、それ以外は `invalid`）
  - `mergeDailyHistoryDocs(expectedMonths: readonly string[], docs: ReadonlyArray<{ id: string; entries?: unknown }>): Record<string, DailyHistory> | null`（`expectedMonths` の全月が揃い `entries` が非 null の plain object ならマージ結果を返し、1 ヶ月でも欠損・不正なら `null`）
  - Firestore 参照ヘルパー:
    - `getLatestDailyHistoryCollectionRef(userId)`
    - `getLatestDailyHistoryMonthRef(userId, monthKey)`
    - `getSnapshotDailyHistoryCollectionRef(userId, snapshotId)`
    - `getSnapshotDailyHistoryMonthRef(userId, snapshotId, monthKey)`
- **テストケース**:
  - `monthKeyOfDate`: `"2026-12-26"` → `"2026-12"`、`"invalid"` / `"2026-1-1"` → `"other"`
  - `splitDailyHistoryFromPayload`: 複数月分割・昇順一意・`basePayload` に `dailyHistory` 不含・空 `{}` → `months: []`・`undefined` → `months: []`
  - `parseStoredMonthKeys`: `undefined` → `missing`、`[]` / `["2026-01", "other"]` → `valid`、`null` / `"2026-01"` / `[123]` / `[""]` / `["2026/01"]` → `invalid`
  - `mergeDailyHistoryDocs`: 全月一致でマージ・1 ヶ月欠損で `null`・`entries` 欠落または非 object で `null`・余分な月文書は無視し、期待月が揃えばマージ

## Task 3: `types.ts`・`snapshotStore.ts`・`snapshots.ts`・`download.ts` 更新
- **対象ファイル**:
  - `src/features/sync/sync/types.ts`:
    - `SyncSnapshotMeta` に `dailyHistoryMonths?: string[]` を追加。
    - `SyncSnapshot` の `data` を `Omit<SyncPayload, "dailyHistory"> & { dailyHistory?: SyncPayload["dailyHistory"] }` とする（`dailyHistory` の欠落のみ許容し、他フィールドの契約は維持）。
  - `src/features/sync/sync/snapshotStore.ts`:
    - 契約コメントを最新保存形（`users/{uid}/dailyHistory/{monthKey}` と `syncSnapshots/{id}/dailyHistory/{monthKey}`、`agentApi` は `dailyHistory` を触らないため `META_KEYS` 未変更であること）へ更新。
    - `listSnapshotsNewestFirst`: `parseStoredMonthKeys(fields.dailyHistoryMonths)` が `valid` ならメタに `dailyHistoryMonths` を含める（一覧表示や削除を壊さないため `invalid` は付与しない）。
    - `saveUploadWithSnapshot`:
      - `writeDirectly(async (transaction) => ...)` 内で最初に `latestSnap = await transaction.get(latestRef)` を実行し、`previousMonths`（`valid` のときのみ）を取得。
      - `splitDailyHistoryFromPayload(payload)` で分割。
      - `latestRef` に `{ ...basePayload, dailyHistoryMonths: months, lastModified, deviceId, updatedAt }` を書き、各 `users/{uid}/dailyHistory/{month}` に `{ entries }` を書き、`previousMonths` のうち `months` に無い月を `transaction.delete`。
      - `snapshotRef` に `{ id, uploadedAt, deviceId, data: basePayload, dailyHistoryMonths: months, updatedAt }`、`payload/main` に `{ data: basePayload, dailyHistoryMonths: months }`、各 `syncSnapshots/{id}/dailyHistory/{month}` に `{ entries }` を書く。
    - `readSnapshot`:
      - `payload/main` のトップレベル `dailyHistoryMonths` を優先して `parseStoredMonthKeys`、無ければ親メタのトップレベルを見る（`data.dailyHistoryMonths` は見ない）。
      - `invalid` なら `FirebaseError(texts.syncError.downloadFailed, "daily-history-invalid")` を投げる。
      - `missing`（旧形式）なら `payloadData` をそのまま返す。
      - `valid` で `months.length === 0` なら `{ ...payloadData, dailyHistory: {} }`。
      - `valid` で `months.length > 0` なら `getDocsFromServer(getSnapshotDailyHistoryCollectionRef(userId, snapshotId))` を読み、`monthSnap.empty` なら `{ ...payloadData, dailyHistory: undefined }`（ローカル保護）、非空なら `mergeDailyHistoryDocs` し、`null` なら `FirebaseError(texts.syncError.downloadFailed, "daily-history-incomplete")` を投げる。
    - `deleteSnapshot(userId, snapshotId, dailyHistoryMonths?)` / `deleteSnapshotDirectly(userId, snapshotId, dailyHistoryMonths?)`:
      - 渡された `dailyHistoryMonths` の各 `syncSnapshots/{id}/dailyHistory/{month}` を同一バッチ／トランザクションで削除する。`undefined`（旧形式）の場合は親文書を読まず月別削除をスキップする。
    - `deleteSnapshotAndPromoteNext(userId, target, next, signal)`:
      - トランザクション内で `latest = await transaction.get(latestRef)` を読み、`latestMonths`（`valid` なら配列、それ以外は `[]`）を取得。
      - 日時が `target.uploadedAt` と一致するとき:
        - `next` があり `next.data.dailyHistory !== undefined`: 分割して `latestRef`・各 `users/{uid}/dailyHistory/{month}` を書き、不要な `latestMonths` を削除。
        - `next` があり `next.data.dailyHistory === undefined`: `latestRef` には `next.data`（`dailyHistory` 不含）と既存の `dailyHistoryMonths: latestMonths` を書いて `users/{uid}/dailyHistory/*` には触れない。
        - `next === null`: `latestRef` と `latestMonths` の各 `users/{uid}/dailyHistory/{month}` を削除。
      - 日時一致・不一致に関わらず、`target.dailyHistoryMonths` の各 `syncSnapshots/{target.id}/dailyHistory/{month}` と `target` 本体を削除。
  - `src/features/sync/sync/snapshots.ts`:
    - `pruneSyncSnapshots` で `excess.map(({ id, dailyHistoryMonths }) => deleteSnapshot(userId, id, dailyHistoryMonths))`。
    - `deleteSyncSnapshot` で `targetMeta.dailyHistoryMonths` を `deleteSnapshotDirectly` へ渡す。
  - `src/features/sync/sync/download.ts`:
    - `readLatestSyncDoc` 取得後、`parseStoredMonthKeys(raw.dailyHistoryMonths)` を判定:
      - `invalid` なら `FirebaseError(texts.syncError.downloadFailed, "daily-history-invalid")` を投げる。
      - `missing`（旧形式）ならそのまま `saveSyncDataToLocal(raw, ...)`。
      - `valid` で `months.length === 0` なら `dailyHistory: {}` を設定。
      - `valid` で `months.length > 0` なら `getDocsFromServer(getLatestDailyHistoryCollectionRef(userId))` を読み、`signal.throwIfAborted()` と `hasPendingWrites` チェック後に `mergeDailyHistoryDocs(months, ...)` が `null` なら `FirebaseError(texts.syncError.downloadFailed, "daily-history-incomplete")` を投げる。

## Task 4: `uploadSize.ts`・`uploadError.ts`・`locales/ja.json` 更新（TDD）
- **対象ファイル**:
  - `src/features/sync/locales/ja.json`: `syncError.documentTooLarge`: `"同期データのサイズが上限を超えているためアップロードできません"` を追加。
  - `src/features/sync/sync/uploadError.ts`: `code === "invalid-argument"` かつ `error.message` が `/maximum size|1,?048,?576/i` に一致する場合は `new Error(texts.syncError.documentTooLarge, { cause: error })` を返す。
  - `src/features/sync/sync/uploadSize.ts`: `syncData.dailyHistory` がある場合は `splitDailyHistoryFromPayload(syncData)` の `{ basePayload, months, monthEntries }` から `baseDoc = { ...basePayload, dailyHistoryMonths: months }` を組み立て、それと各 `{ entries }` の最大 UTF-8 バイト数を返す。`undefined` の場合は従来どおり `JSON.stringify(syncData)` の UTF-8 バイト数。`SYNC_UPLOAD_WARN_BYTES = 786_432` は不変。

## Task 5: 既存・新規テスト更新と検証
- **対象ファイル**:
  - `src/features/sync/__tests__/uploadSize.test.ts`（`786432` リテラル維持、`baseDoc` 最大／特定月最大・228 日分相当で閾値未満を確認）
  - `src/features/sync/__tests__/uploadError.test.ts`（`invalid-argument` + 最大サイズメッセージ、`code` のみ／メッセージのみの負例）
  - `src/features/sync/__tests__/sync.upload.test.ts`（分割書き込み・旧月削除・`transaction.get` 対応）
  - `src/features/sync/__tests__/sync.download.test.ts`（新形式復元・空配列・旧形式・不正値・一部欠損・月別取得後の `hasPendingWrites` および `signal` 中断）
  - `src/features/sync/__tests__/snapshots.test.ts`, `snapshots.edgeCases.test.ts`, `snapshotRoundTrip.integration.test.ts`（優先順：`payload/main` と親メタ衝突・`payload/main` が `invalid` で親メタにフォールバックしないこと・`data.dailyHistoryMonths` のみは旧形式扱い、3 分岐、`dailyHistoryMonths` 不正値時の `daily-history-invalid`、`undefined` 時のローカル保持、旧形式削除時の月別スキップ、日時不一致削除、昇格時の不要な旧月削除、`next === null` 全削除時の `latestMonths` 全月削除、`undefined` 昇格時の `latestMonths` 保持）
  - `src/features/sync/__tests__/sync.test.utils.ts`（必要なモック補助のみ最小追加）
- **検証コマンド**:
  - `npm test -- src/features/sync`
  - `npm run lint`
  - `npm run typecheck`
  - `npm run typecheck:functions`
