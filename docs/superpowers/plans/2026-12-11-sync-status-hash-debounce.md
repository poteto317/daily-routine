# 同期ステータス再計算デバウンス Implementation Plan

**Goal:** #57 — LOCAL_DATA_UPDATED 経路の同期ハッシュ再計算をデバウンスし、値が変わらない `sync-status-changed` を止める。計測で前後を固定。

**設計書:** `docs/superpowers/specs/2026-12-11-sync-status-hash-debounce-design.md`

**知見:** L-399, L-108, L-187

**コミット責務（予定）:**
1. `setSyncStatus` の等価時イベント／保存抑制 + `statusStore` テスト
2. schedule/cancel スケジューラ + デバウンス／maxWait／計測テスト
3. Header / CloudSync 購読を schedule に配線 + 既存テスト更新

---

### Task 1: setSyncStatus の値変化時のみ発火（R6）

- [x] `src/features/sync/sync/statusStore.ts` でマージ後の `SyncStatus` を現行と比較（全フィールド）。一致なら return（setItem も dispatch もしない）
- [x] `statusStore.test.ts`: 同じ内容で 2 回 → イベント 1 回。1 フィールド変更 → 2 回目も発火。ストレージ未変更を確認
- [x] `npx jest src/features/sync/__tests__/statusStore.test.ts` 緑

### Task 2: モジュール単一スケジューラ（R1–R4, R7）

- [x] 新規（または `remoteStatus.ts` 隣）に `SYNC_STATUS_REFRESH_WAIT_MS = 300`、`SYNC_STATUS_REFRESH_MAX_WAIT_MS = 1000` を export
- [x] `scheduleRefreshSyncStatusFromStoredRemote` / `cancelScheduledRefreshSyncStatusFromStoredRemote` を実装（待ち＋maxWait、走ったら両 clear して ID null、次通知から数え直し）
- [x] `refreshSyncStatusFromStoredRemote` は即時のまま。schedule 内からそれを呼ぶ
- [x] index / sync 公開 API から schedule・cancel・定数を export（既存パターンに合わせる）
- [x] テスト（fake timers）:
  - R2: 間隔 **&lt;100ms**（例 50ms）× **N=5**（span &lt; 1000）。最後の通知から **299ms で実行 0**、**+1ms（計 300ms）で合計ちょうど 1**
  - R3: 100ms 間隔で通知を **t=0..900** まで（t=1000 には通知しない）。t=999 で実行 0、t=1000 で 1。その後 t=1100 に次通知 1 回だけ → t=2099 でまだ 1、t=2100 でちょうど 2。t=0 即時なし
  - cancel: 直後に timer count 0。続けて再 `schedule` し、299ms で 0・300ms で 1（両 ID を null にしたあと待ちだけが張り直ることを L-108 で固定）
  - 計測: `hasLocalChanges` かつ同期済みハッシュありの fixture で `computeContentHash` を数える。即時 N 回 → N、schedule N 回＋静穏 → 1。大きめ fixture の bytes と 1 回 ms をコメント／メッセージに残す
- [x] 関連 jest 緑

### Task 3: 購読配線（R5, R4）

- [x] `registerHeaderSyncListeners` 内の LOCAL_DATA_UPDATED ハンドラが **`scheduleRefreshSyncStatusFromStoredRemote` を直接呼ぶ**（`recalculateSyncStatus` 引数は LOCAL_DATA 経路では使わない／削除可）。`recalculateHeaderSyncStatus` は即時 `refreshSyncStatusFromStoredRemote` のまま
- [x] `useCloudSyncStatusState.ts` の LOCAL_DATA_UPDATED も schedule を直接登録。unregister はリスナー削除のみ（cancel しない）
- [x] テスト: schedule を spy。`recalculateHeaderSyncStatus` の既存即時 refresh 断言は維持（schedule に寄せない）
- [x] **R4 テスト**: header の dispose と CloudSync unmount で `cancelScheduled…` が **0 回**
- [x] `npx jest` 対象テスト緑。続けて `npm run typecheck`（プロジェクトの検証コマンド）

### Task 4: 検証まとめ

- [x] 設計 R1–R8 をテスト／コードで満たすこと確認
- [x] #88 は触らない
