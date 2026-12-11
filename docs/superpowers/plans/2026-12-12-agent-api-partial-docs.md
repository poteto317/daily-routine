# エージェント API の部分読み・hot 差分履歴 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or executing-plans.

**Goal:** #62 — API 1 回の `users/{uid}` 読取バイトと、API 連続書き込み時のスナップショット書き込みバイトを減らす（設計: `docs/superpowers/specs/2026-12-12-agent-api-partial-docs-design.md`）。

**Architecture:** リソース単位フィールド表 → `getAll`/`transaction.getAll` + `fieldMask`（payload ありの API 最新）/ 全文 get（それ以外）。書き込み mode hot は最新 API。hot は親 `data.<k>` と `payload/main` の `data.<k>` を両方 FieldPath update（L-7530）。payload 欠落時は **users/{uid} の全文 current** を基点にフル二重 set（親の薄い data は使わない）。

**Tech Stack:** firebase-admin Firestore、既存 fakeFirestore、Jest

## Global Constraints

- コミットはこのプランでは行わない（`/commit-ja`）。
- テストは `npm test -- <path>`（repo root）。
- 二重書き（親 `data` + `payload/main`）を維持する。
- 作業ブランチ: `feat/agent-api-partial-docs`
- 書き込みの `fields` には必ず `lastModified` を含める（Task 2 が保証。Task 3 受入でも確認）。

---

### Task 1: フィールド表 + 契約テスト

**Files:** `firebase-functions/src/agentApi/resourceFields.ts` + `__tests__/resourceFields.test.ts`

- `fieldsForResource(resource: ResourceName): string[]` — 設計の表（読取∪変更）。未知は型で到達不能。
- 先頭で operations を grep / import し、実読取・変更キー ⊆ 表の契約テスト。
- リテラル固定: expenses⊇`budgetCategories`、workoutRecords⊇`workoutExercises`、todoItems⊇`todoCategories`。

### Task 2: deps 契約と applyChanges まで fields を通す

**Files:** `handlerDeps.ts`, `executeOperation.ts`, `firestoreDeps.ts`, `syncWriter.ts`（シグネチャのみ先に）

- `readData(uid, fields)` / `runWrite(uid, build, fields)`
- `applyChanges(db, uid, build, deps, fields)` — firestoreDeps から fields を渡す（分断しない）
- list: `fieldsForResource` → `db.getAll(ref, { fieldMask: fields })`
- write: `fieldsForResource` + `lastModified` → runWrite
- fakeFirestore: `getAll` の fieldMask 対応（list 用）

### Task 3: syncWriter の hot/cold 読取順

**Files:** `syncWriter.ts`, `fakeFirestore.ts`, tests

読取順（すべて書き込み前）:

1. `snapshotsRef.orderBy(...).select("deviceId")`
2. 最新 doc の `payload/main` を get（存在確認）。必要なら親の `data` も get（フォールバック基点）
3. hot（最新 API かつ payload あり）: `transaction.getAll(userRef, { fieldMask: fields })`（引数 `fields` に `lastModified` が含まれることを assert）
4. cold（それ以外）: `transaction.get(userRef)` 全文

受入テスト:

- cold（deviceId≠api）で全文 get が呼ばれ、無関係フィールドが outcome / スナップショットに残る
- hot で tx `getAll`+fieldMask が使われ、mask 外キーが `current` に乗らない（fake）

### Task 4: snapshotWriter hot の FieldPath 二重 update

**Files:** `snapshotWriter.ts`, `fakeFirestore.ts`, `adminSdk.ts`（FieldPath 再エクスポートが必要なら）, tests

- `saveApiSnapshot` に `changes`（キー集合）と mode を渡す
- hot overwrite: 親 `data.<k>` と `payload/main` の `data.<k>` を FieldPath update + メタ
- payload 欠落フォールバック: **基点は users の全文 current**（partial は使わない。親 snapshot の薄い data も使わない）→ 二重 set
- fake: 点パス / ネスト `data.<k>` update を実装
- テスト:
  - hot 2 回目で無関係キーが親・payload 両方に残る
  - 書き込み対象キー数が changes に比例（バイト削減の代理）
  - payload 欠落 → 親 snapshot `data` 基点の二重 set（user partial 不使用）

### Task 5: 計測（自動）と verify

- 読取: 大 `journalHistory` fixture + todo 更新で fieldMask 件数／読取シリアライズ長がフル get より小さいことを assert
- 書込: Task 4 のキー数／シリアライズ長 assert
- `npm run lint` / typecheck / agentApi 関連テスト

## 完了報告に書くこと

- 読取・hot 書き込みの削減（テストの数値）
- cold / hot のテスト結果
- L-7530 二重書き維持
