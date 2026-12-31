# Web 版ダウンロード通知の変更 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 上書きの承認後、成功時に追加入力なしで記録を反映する。

**Architecture:** ヘッダーの同期結果に対する表示と再読み込みだけを変更する。既存の確認と同期処理を使う。

**Tech Stack:** Next.js、TypeScript、Jest、React Testing Library

**Spec:** [設計書](../specs/2026-12-31-download-feedback-design.md)

## 制約

確認の文言・キャンセル処理、同期の保存先、モバイル版は維持する。新しいモーダルやキー操作は導入しない。

### Task 1: ヘッダーの通知と反映

- [x] `src/hooks/__tests__/headerSyncFeedback.test.ts` と `useHeaderSyncController.test.ts` で downloaded のメッセージと通知がなく再読み込みが1回であること、失敗・中止・スキップ・アップロードの挙動を確認する。`src/layouts/__tests__/Header.sync.test.tsx` では確認・ダウンロード・再読み込み各1回と通知なしを確認する。
- [x] `npm test -- --runInBand headerSyncFeedback useHeaderSyncController Header.sync useHeaderSyncFeedbackActions` で旧通知による失敗と既存の確認拒否テストを確認する。
- [x] `src/hooks/headerSyncMessages.ts` で downloaded を通知対象から外し、`src/hooks/locales/ja.json` の成功文を削除する。`src/hooks/headerSyncFeedback.ts` ではメッセージがある場合だけ通知し、成功時の再読み込みを独立させる。
- [x] 同じテストと `npm run verify` を実行する。実装と対応するテストを同じコミットにまとめる。
