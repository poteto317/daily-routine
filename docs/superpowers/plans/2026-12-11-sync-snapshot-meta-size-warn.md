# 同期履歴メタ取得とサイズ警告 Implementation Plan

**Goal:** #58 — 履歴一覧は本文を含まない（payload 分離）。手動 upload で UTF-8 ≥ **786432** なら警告。キャンセルは成功・失敗 alert にしない。

**設計書:** `docs/superpowers/specs/2026-12-11-sync-snapshot-meta-size-warn-design.md`

**コミット責務:**
1. snapshotStore メタ/本文分離 + 削除前 readSnapshot 昇格
2. サイズ警告 + SyncUploadCancelledError + 呼び出し側
3. docs

### Task 1: 一覧メタのみ + 削除前本文

- [ ] 本文を `payload/main` に分離。`listSnapshotsNewestFirst` は親メタのみ
- [ ] `SyncSnapshot.data?`
- [ ] `deleteSyncSnapshot`: 最新削除時、**削除前**に `readSnapshot`。`data` で昇格。失敗なら削除しない
- [ ] `applySyncSnapshot`: data 無しは失敗
- [ ] テスト・既存一覧 data 期待の修正

### Task 2: サイズ警告

- [ ] 定数と `measureSyncUploadBytes`、手動のみ `warnOnLargePayload`
- [ ] `SyncUploadCancelledError`、呼び出し側 cancelled 非成功・非失敗
- [ ] テスト

### Task 3: 検証

- [ ] typecheck + 関連 jest
