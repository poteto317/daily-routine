# 同期機能レジストリ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans.

**Goal:** 同期の collect / normalize / save / hasLocal を featureRegistry 駆動にし、直列挙を消す。転送は collect のみ共有、restore は現行契約のまま。

**Architecture:** `src/features/sync/sync/featureRegistry.ts` がアダプタ配列を export。`localData.ts` はレジストリを reduce。`dateKeyMigration` は lib 登録口へ features がコールバック登録。`USER_DATA_KEYS` との差は `selected-todo-list-id` のみをテスト固定。

**Spec:** `docs/superpowers/specs/2026-12-12-sync-feature-registry-design.md`

## Global Constraints

- 転送 restore ≠ 同期 save（dailyProgress / settings）
- hasLocal はエントリ述語（settings 除外等の現行）
- migrateDateKeys は sync save 後 1 回
- キーテストは集合完全一致（件数だけ禁止）
- 検証: `npm run verify:fast`（functions の既存 TS2559 は別件なら記録）

**新機能追加チェックリスト（レジストリ以外）:** SyncPayload 型、USER_DATA_KEYS/storageKeys、転送グループ所属・ラベル・validate

---

### Task 1: レジストリ型とキー一致テスト（失敗から）

**Files:** Create `featureRegistry.ts`（型 + 空 or 最小）、Create `__tests__/featureRegistry.test.ts`

- [ ] SyncPayload キー ≡ レジストリ payload キー
- [ ] USER_DATA_KEYS − **レジストリが載せる同期用 storageKeys** ≡ `["selected-todo-list-id"]`（todo の全 storageKeys 定数ではない）
- [ ] Commit: `test(sync): 機能レジストリのキー集合一致テストを追加`

### Task 2: 既存アダプタをレジストリへ載せる

**Files:** Modify `budgetSyncData.ts`, `todoListSyncData.ts`, `workoutSyncData.ts`, `syncDataNormalizer.ts`, `localDataHelpers.ts`, Create/Modify registry entries for core fields

- [ ] 各機能の collect/normalize/save/hasLocal をエントリ化（振る舞い不変）
- [ ] Commit: `refactor(sync): 機能別syncDataをレジストリエントリへ載せる`

### Task 3: localData をレジストリ駆動に

**Files:** Modify `localData.ts`

- [ ] collect/save/normalize/**hasLocal** を reduce（`localDataHelpers` の直列挙をやめる）
- [ ] dailyProgress / settings 契約維持
- [ ] `migrateDateKeys` は **全 save の後かつ `withSyncBatch` 内**で 1 回（外に出さない）
- [ ] 既存 sync テスト緑
- [ ] Commit: `refactor(sync): collect/save/hasLocalをfeatureRegistry駆動にする`

### Task 4: dateKey 登録口（lib←features）

**Files:**
- Modify `dateKeyMigration.ts`（登録 API + 未登録なら migrate は false / マーカー非書込）
- Create `src/features/sync/sync/dateKeyMigrationRegistration.ts`（meal/weight を登録。**ログイン経路が必ず import する既存入口**から side-effect import — 例: `src/features/sync/sync/localData.ts` または sync の barrel。auth handler は触らない）
- Modify `dateKeyMigration.test.ts` — テスト内だけの `register()` で緑にしない。本番と同じ registration import で meal/weight が呼ばれることを固定

- [ ] lib が features を import しない
- [ ] 未登録時は完了マーカーを書かない（空振りで L-7613 相当を防ぐ）
- [ ] Commit: `refactor(storage): dateKey移行の登録をlib登録口へ移す`

### Task 5: 転送 collect の二重定義削減（restore は触らない）

**Files:** Modify `dataTransferGroups.ts` / `recordGroup.ts` 等の **collect のみ** + テスト

- [ ] 同期 collect をそのまま返さない。`progress`/`history` 別名と progress null 非書き出しを維持
- [ ] テスト: 書き出しキーが `progress`/`history` であり `dailyProgress`/`dailyHistory` を含まない
- [ ] restore・validate・空取り込み・時刻非更新は変更しない
- [ ] Commit: `refactor(settings): 転送collectを同期アダプタと共有する`

### Task 6: 検証

- [ ] `npm run verify:fast`（または lint+typecheck+jest）。functions 既存失敗は記録
