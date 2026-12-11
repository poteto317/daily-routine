# syncRoutines 入力の件数・文字数上限 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox (`- [x]`) syntax.

**Goal:** `syncRoutines` の `routines` 件数・`title` 長・`daysOfWeek` 配列長に上限を付け、超過を既存どおり 400 で拒否する（#53）。共有 `notificationRoutine` は変えない。

**Architecture:** `firebase-functions/src/sync-helpers/request.ts` で sync 専用に `notificationRoutine` を extend し、`title` は UTF-16 の `value.length <= 200`（`refine`。Zod 4 の `.max` はコードポイントのため使わない）、`daysOfWeek.max(8)`、`routines.max(100)` を置く。定数 `const MAX_SYNC_ROUTINES = 100`（export しない）。共有スキーマと抽出経路は触らない。境界テストは他上限を満杯にしない（L-187）。

**Tech Stack:** zod、Jest（node）、既存 `parseSyncRequestBody`。

**設計書:** `docs/superpowers/specs/2026-12-11-sync-routines-input-limits-design.md`

**知見:** L-187（ちょうど max 成功・max+1 失敗、上限だけが落とす変異。他上限未満に固定）

---

## ファイルマップ

| ファイル | 役割 |
|---|---|
| `firebase-functions/src/sync-helpers/request.ts` | sync 専用スキーマ＋定数 |
| `firebase-functions/src/sync-helpers/__tests__/request.test.ts` | R1–R4 境界 |
| `firebase-functions/src/notification-schema.ts` | **変更しない** |
| `firebase-functions/src/__tests__/notification-schema.test.ts`（新規） | R5: `notificationRoutine.safeParse` で title 201・daysOfWeek 長さ 9 が成功（`@jest-environment node`） |

---

### Task 1: 失敗する境界テスト（TDD）

**Files:** `request.test.ts`、`firebase-functions/src/__tests__/notification-schema.test.ts`（新規）

- [x] ヘルパー: 正常な 1 routine（短い title・短い daysOfWeek）と token を固定
- [x] R1: 要素はすべて正常。`routines` **100** 件 → success、**101** 件 → failure（件数だけが原因）。期待値はリテラル 100/101（`MAX_SYNC_ROUTINES` 参照禁止）
- [x] R2: title 200 文字（ASCII）→ success、201 → failure。routines は 1 件、daysOfWeek は短い
- [x] R3: daysOfWeek `[0,1,2,3,4,5,6,7]` → success、9 要素（全曜日＋重複）→ failure。`[0,0]` は success。他フィールドは上限未満。上限ごとに独立した `it`
- [x] R5: 新規 `notification-schema.test.ts` で `notificationRoutine.safeParse` — title 201 と daysOfWeek 長さ 9（要素 0–7）が **success**
- [x] 既存の「不正な設定を拒否」「空配列許可」は残す
- [x] 実装前の確認: 超過（101 / title 201 / daysOfWeek 9）は red。ちょうど上限（100 / title 200 / daysOfWeek 8）と `[0,0]` と R5 は現行スキーマで green

### Task 2: sync 専用スキーマ

**Files:** `request.ts`

- [x] `const MAX_SYNC_ROUTINES = 100`（export しない）
- [x] sync 用 routine: `notificationRoutine.extend({ title: shape.title.refine((v) => v.length <= 200), daysOfWeek: shape.daysOfWeek.max(8) })`（ユニーク制約は付けない）
- [x] `routines: z.array(syncRoutine).max(MAX_SYNC_ROUTINES)`
- [x] `notification-schema.ts` は差分ゼロ

### Task 3: 確認

- [x] ルートで `npm test -- firebase-functions/src/sync-helpers/__tests__/request.test.ts firebase-functions/src/__tests__/notification-schema.test.ts`
- [x] `npm run typecheck:functions` と `npm run lint`
- [x] R4 変異（一時破壊→対応 `it` だけ red→戻す）: `.max(100|200|8)` を外す／1 減らす（ちょうど上限の成功が red）／1 増やす（超過の失敗が red）。共有へ `.max` を足すと R5 だけ red。daysOfWeek に unique を足すと `[0,0]` だけ red
