# 起動時の users/{uid} 読み取りを 1 回にまとめる 実装プラン

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 起動時の `users/{uid}` 読み取りを共有 `onSnapshot` 1 本にし、ヘッダーの `getDoc` と死んだ `initialSync` を削除する（カード #64）。

**Architecture:** `userDocWatch.ts` が refcount 付きで 1 本の `onSnapshot` を持つ。`watchRemoteChanges` はそれに委譲し、`getOrCreateUser()` 解決後に購読を開始、呼び出し直後にキャンセル可能な解除関数を返す。ヘッダーは `getDoc` せず共有購読を張る。設計: `docs/superpowers/specs/2026-12-12-user-doc-single-read-design.md`。

**Tech Stack:** Next.js / React、Firebase client SDK、Jest（`npm test -- <path>`）

## Global Constraints

- Firestore の `onSnapshot` はアプリ全体で最大 1 本（refcount 0 で解除）。
- 起動パスに `refreshRemoteSyncStatus` / ヘッダー由来 `getDoc` を残さない。
- `getOrCreateUser` 失敗は status 不変（現行）。`onSnapshot` error は既存どおり status error。
- `initialSync` と自動 download は復活させない。
- コミットはこのプランでは行わない。
- 作業ブランチ: `feat/user-doc-single-read`（main から切る）。

## File Structure

- Create: `src/features/sync/sync/userDocWatch.ts`
- Create: `src/features/sync/__tests__/userDocWatch.test.ts`
- Modify: `src/features/sync/sync/watchRemote.ts` — 共有へ委譲
- Modify: `src/hooks/useHeaderSyncStatus.ts` — getDoc 削除、watchRemoteChanges 登録
- Modify: `src/features/sync/sync.ts` / `index.ts` — export 整理
- Delete: `src/features/sync/sync/remoteStatus.ts` の `refreshRemoteSyncStatus`（比較ヘルパは残す）
- Delete: `src/features/sync/sync/initialSync.ts` と `initialSync.test.ts`、remoteStatus.refresh テスト
- Modify: ヘッダー／設定の mock setup から `refreshRemoteSyncStatus` を外す

---

### Task 1: userDocWatch の失敗するテストを先に書く

**Files:** Create `src/features/sync/__tests__/userDocWatch.test.ts`

- [x] **Step 1: mock** — `onSnapshot` / `getOrCreateUser` / Firestore `doc`
- [x] **Step 2: 二重 subscribe** — `onSnapshot` 1 回。snapshot 1 回で両 callback。片方解除後は残り callback だけ。両方解除で `unsubscribe` 1 回
- [x] **Step 3: 解決前後** — `getOrCreateUser` resolve 前は `onSnapshot` 0。resolve 後 1。in-flight 中に片方だけ解除しても残購読で 1 本張る。全キャンセルなら 0
- [x] **Step 4: 認証失敗** — `getOrCreateUser` reject で `onSnapshot` 未呼出・status（`setSyncStatus`）不変
- [x] **Step 5: 未実装で失敗することを確認**

Run: `npm test -- src/features/sync/__tests__/userDocWatch.test.ts`

---

### Task 2: userDocWatch を実装し watchRemoteChanges を委譲

**Files:** `userDocWatch.ts`, `watchRemote.ts`, `watchRemote.test.ts`

- [x] **Step 1: `subscribeUserDoc` 実装（refcount・`getOrCreateUser` 後・解除でキャンセル）**
- [x] **Step 2: `watchRemoteChanges` は共有へ委譲。戻りは常に解除関数（`null` 廃止）。status / notify / onSnapshot error は維持**
- [x] **Step 3: `watchRemote.test.ts` を新契約に書き換え（未ログイン `null`・`currentUser` 同期前提を捨てる）**
- [x] **Step 4: `watchRemoteChanges` を 2 回呼んで `onSnapshot` 1 回を断言（委譲漏れ防止）**
- [x] **Step 5: テスト通過**

---

### Task 3: ヘッダーから getDoc を外し共有購読を張る

**Files:** `useHeaderSyncStatus.ts`、`useHeaderSyncStatus.test.tsx`、関連 mock setup

- [x] **Step 1: `refreshRemoteSyncStatus` を削除し `watchRemoteChanges(() => {})` を effect で登録・cleanup**
- [x] **Step 2: テストで `watchRemoteChanges` 登録・unmount 解除・`refreshRemoteSyncStatus` / `getDoc` 未呼出を断言**

---

### Task 4: refreshRemoteSyncStatus と initialSync を削除

**Files:** remoteStatus.ts、exports、tests、mock setups

- [x] **Step 1: `refreshRemoteSyncStatus` を削除。`remoteStatus.refresh.test.ts` は `refreshRemoteSyncStatus` の describe だけ削除し、`refreshSyncStatusFromStoredRemote` のテストは残す**
- [x] **Step 2: `initialSync` ファイル・export・テストを削除**
- [x] **Step 3: 参照切れを直し対象スイートを通す**

---

## 完了前チェック

- [x] `watchRemoteChanges`×2 で `onSnapshot` 1 回
- [x] ヘッダー起動に getDoc / refreshRemoteSyncStatus 無し
- [x] キャンセル可能な解除・認証失敗で status 不変
- [x] initialSync / refreshRemoteSyncStatus がコードベースから消えている
