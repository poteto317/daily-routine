# API キー有効期限と最終使用日時 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** 期限切れ API キーを拒否し、有効キー使用時に `lastUsedAt` を更新する。新規発行に 90 日の `expiresAt` を付ける（#52）。

**Architecture:** クライアント発行で `expiresAt` を付与し rules で未来かつ 91 日以内を強制。`resolveUidByApiKey` が **保存済み `expiresAt`** と now を比較して null。成功時のみ Admin が `lastUsedAt` を update（失敗しても uid は返す）。`createdAt + TTL` の再計算はしない。

**Tech Stack:** Firestore rules、Admin SDK、Jest、既存 api-key feature。

**設計書:** `docs/superpowers/specs/2026-12-11-api-key-expiry-last-used-design.md`

**知見:** L-002 / L-021 / L-001

---

## ファイルマップ

| ファイル | 役割 |
|---|---|
| `src/features/api-key/apiKeyTtl.ts`（新規） | `API_KEY_TTL_MS` |
| `src/features/api-key/apiKeyRepository.ts` | 発行時 `expiresAt` |
| `firestore.rules` | create に expiresAt（現行条件維持） |
| `src/features/api-key/__tests__/rulesConsistency.test.ts`（新規） | **apiKeys の `allow create` 節だけ**を切り出して突合（bugReports と混ぜない） |
| `firebase-functions/src/agentApi/apiKeyLookup.ts` | 保存済み expiresAt 判定＋ lastUsedAt |
| `firebase-functions/src/agentApi/__tests__/apiKeyLookup.test.ts` 等 | 成功フィクスチャに未来 expiresAt。欠落成功を残さない |
| `firebase-functions/src/agentApi/__tests__/fakeFirestore.ts`（または同等） | doc に `update` を足す |
| 対応 `__tests__` | R1〜R5・R4b |

---

### Task 1: TTL 定数と発行（TDD）

- [x] `API_KEY_TTL_MS = 90 * 24 * 60 * 60 * 1000` を追加
- [x] `apiKeyRepository` の `batch.set` に `expiresAt: Timestamp.fromMillis(Date.now() + API_KEY_TTL_MS)`
- [x] テスト: `Date.now` を固定し、`batch.set` 第 2 引数が `{ uid, createdAt, expiresAt: Timestamp.fromMillis(fixedNow + API_KEY_TTL_MS) }` と **完全一致**

### Task 2: rules（TDD）

- [x] `src/features/api-key/__tests__/rulesConsistency.test.ts` で **`match /apiKeys/{keyHash}` の `allow create` 節だけ**を切り出す（L-030）
- [x] 認証、`keyHash` 正規表現、`uid`、`createdAt == request.time` が残っていること
- [x] `keys().hasOnly(["uid", "createdAt", "expiresAt"])`、timestamp、`expiresAt > request.time`、`expiresAt <= request.time + duration.value(91, 'd')`
- [x] `allow update: if false` が残ること
- [x] rules の `duration.value(91, 'd')` を読み、`API_KEY_TTL_MS < 91 * 24 * 60 * 60 * 1000` を突合
- [x] `firestore.rules` を更新

### Task 3: resolveUidByApiKey（TDD）

- [x] コメントを「失効は削除のみ」から期限拒否＋削除に更新
- [x] 比較対象は **ドキュメントの `expiresAt`**（`createdAt + TTL` 再計算禁止: createdAt が古く expiresAt が未来なら通す）
- [x] `now >= expiresAt.toMillis()` → null（境界 `==` も null）。欠落・非 Timestamp → null
- [x] 拒否時は `update` を呼ばない（期限切れ・欠落・非 Timestamp・uid 不正）
- [x] 有効 → uid、かつ `update({ lastUsedAt: FieldValue.serverTimestamp() })`。失敗時は **平文キーを出さずログ**し uid を返す（R4b）
- [x] 既存成功フィクスチャを未来 `expiresAt` 付きに直す。欠落のまま uid 期待を残さない。fake に `update` を足す
- [x] `now` は引数で差し替え可能

### Task 4: 確認

- [x] 関連 Jest・typecheck
