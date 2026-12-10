# 不具合報告の匿名拒否 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Firebase の匿名ユーザーが不具合報告を作れないようにし、匿名 UID の作り直しで日次ユーザー枠を回避して全体枠を使い切ることを防ぐ。

**Architecture:** ルール・クライアント・Functions（＋未デプロイ callable）の各入口で、設計書の層別判定に従って匿名を拒否する。Functions は `claimBugReportProcessing` より前に fail-closed で止め、`errorCode: anonymous_not_allowed` を書く。`AuthGuard` とローカル擬似認証経路は触らない。

**Tech Stack:** Firestore Security Rules、Next.js / Firebase Auth クライアント、firebase-admin Auth、Jest。

**設計書:** `docs/superpowers/specs/2026-12-11-bug-report-reject-anonymous-design.md`

**知見:** L-021 / L-001 / L-462（対象外の明示）

---

## ファイルマップ

| ファイル | 役割 |
|---|---|
| `firestore.rules` | create に `sign_in_provider != 'anonymous'` |
| `src/features/bug-report/__tests__/rulesConsistency.test.ts` | ルール文言の固定 |
| `src/features/bug-report/api.ts` | 匿名/未ログインで reject。`getOrCreateUser` を報告経路から外す |
| `src/features/bug-report/__tests__/api.test.ts` | 上記の失敗・非匿名成功 |
| `src/features/bug-report/components/BugReportPage.tsx`（必要なら小さな子） | 匿名時はフォーム不可＋ログイン案内 |
| `src/features/bug-report/hooks/useBugReportForm.ts` / locales | 案内文言・状態 |
| `src/features/bug-report/__tests__/BugReportPage.test.tsx` | 匿名で送信成功にならない |
| `firebase-functions/src/bugReport/isAnonymousBugReportOwner.ts`（新規） | Admin `getUser` による匿名判定 |
| `firebase-functions/src/bugReport/processBugReport.ts` | claim 前に拒否して `anonymous_not_allowed`（戻りは `ProcessBugReportResult` の `"error"`。`handleBugReport` は void のためここに置かない） |
| `firebase-functions/src/bugReport/__tests__/*` | 枠非消費・errorCode |
| `firebase-functions/src/bugReport/imageIntake/imageReportFunctions.ts` | callable で token の sign_in_provider 拒否 |
| `firebase-functions/src/bugReport/imageIntake/__tests__/*` | callable 拒否テスト |

---

### Task 1: Firestore ルールと consistency テスト

**Files:**
- Modify: `firestore.rules`
- Modify: `src/features/bug-report/__tests__/rulesConsistency.test.ts`

- [ ] **Step 1:** `rulesConsistency` に「bugReports create が `sign_in_provider` で anonymous を拒否する」断言を追加し、失敗することを確認する。
- [ ] **Step 2:** `firestore.rules` の `allow create` に `request.auth.token.firebase.sign_in_provider != 'anonymous'` を追加する。
- [ ] **Step 3:** 該当テストを通し、既存の bugReports 断言も通ることを確認する。

---

### Task 2: クライアント API の匿名拒否（TDD）

**Files:**
- Modify: `src/features/bug-report/api.ts`
- Modify: `src/features/bug-report/__tests__/api.test.ts`

- [ ] **Step 1:** テスト: `currentUser` が無い / `isAnonymous: true` のとき `setDoc`・callable が 0 回で **reject** する。
- [ ] **Step 2:** テスト: 非匿名ユーザーは従来どおり `setDoc` する（`getOrCreateUser` は使わない想定に合わせてモックを直す）。
- [ ] **Step 3:** `submitBugReport` を実装: `getAuthInstance().currentUser`（または同等）を使い、未ログイン・匿名は reject。成功時のみ書き込み。
- [ ] **Step 4:** `api.test.ts` をすべて通す。

---

### Task 3: 報告ページの匿名案内（TDD）

**Files:**
- Modify: `src/features/bug-report/components/BugReportPage.tsx` および関連 hook / `locales/ja.json`
- Modify: `src/features/bug-report/__tests__/BugReportPage.test.tsx`

- [ ] **Step 1:** テスト: 匿名ユーザーでは送信コントロールが使えず、ログイン案内が出る。送信成功表示にならず、入力も消えない。
- [ ] **Step 2:** テスト: 未ログイン相当（`user == null` を報告ページが扱える範囲で）でも成功表示・入力消去にならない（ページが AuthGuard 内なら、API 側の未ログイン reject テストで代用し、ページテストにはその前提を書く）。
- [ ] **Step 3:** `useAuth` の `user.isAnonymous` を見て UI を分岐する（`AuthGuard` は変更しない）。
- [ ] **Step 4:** ページ系テストを通す。

---

### Task 4: Functions の claim 前拒否（TDD）

**Files:**
- Create: `firebase-functions/src/bugReport/isAnonymousBugReportOwner.ts`
- Modify: `processBugReport.ts`（依存注入で判定を差し替え可能に。拒否時は `"error"` を返す）
- Modify/Create: 対応 `__tests__`

- [ ] **Step 1:** 判定ヘルパのテスト: `providerData=[]` かつ email 無し → 匿名 true。email ありまたは provider あり → false。
- [ ] **Step 2:** 処理フローのテスト（いずれも `claimProcessing` 0 回、`errorCode: "anonymous_not_allowed"`、結果 `"error"`）:
  - 匿名相当（providerData 空・email 無し）
  - ユーザー未存在
  - `getUser` 失敗
- [ ] **Step 3:** 実装してテストを通す。非匿名の既存パスは壊さない。

---

### Task 5: 画像 callable のソース側拒否

**Files:**
- Modify: `firebase-functions/src/bugReport/imageIntake/imageReportFunctions.ts`
- Modify: 対応テスト

- [ ] **Step 1:** テスト: `auth.token.firebase.sign_in_provider === 'anonymous'`（または同等の callable auth）で拒否。
- [ ] **Step 2:** 実装してテストを通す。

---

### Task 6: 匿名 UID 作り直しでも作成できないことの固定

**Files:** 既存の api / rulesConsistency / Functions テストのいずれか（新規ファイル可）

- [ ] **Step 1:** テストを追加する: 匿名 UID `A` では作成拒否 → 別の匿名 UID `B` でも作成拒否（クライアント API で `setDoc` 0 回、またはルール／Functions の拒否が UID に依存せず繰り返せることを固定）。全体枠（claim）を消費しないことは Task 4 と合わせて確認する。
- [ ] **Step 2:** テストを通す。

---

### Task 7: 検証コマンド

- [ ] **Step 1:** 変更に関係する Jest（bug-report・firebase-functions/bugReport）を通す。
- [ ] **Step 2:** リポジトリの通常検証（`npm run verify` または package.json にある同等）を通す。通るまで次工程（refactor-srp）に進まない。

**コミットはしない**（`/feature` の手順。後続の `/commit-ja` に任せる）。
