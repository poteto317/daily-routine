import type { FieldValue } from "firebase/firestore";

/**
 * 不具合報告の処理状態。
 * - pending: クライアントが作成した直後（未処理）
 * - processing: Cloud Functions が処理中
 * - issued: かんばんアイテム作成済み
 * - error: Issue 化に失敗
 */
type BugReportStatus = "pending" | "processing" | "issued" | "error";

/**
 * 報告時に自動収集するメタ情報。個人情報は含めず最小限に留める。
 */
export interface BugReportMeta {
  appVersion: string;
  userAgent: string;
  url: string;
  locale: string;
  timezone: string;
  createdAtClient: string;
}

/**
 * ユーザーが入力する報告内容。
 */
export interface BugReportInput {
  title?: string;
  description: string;
  stepsToReproduce?: string;
}

/**
 * クライアントが Firestore へ書き込む本文のみのペイロード。
 * サーバ専用フィールド（issueNumber 等）は含めない。
 * createdAt / updatedAt は serverTimestamp() を渡すため FieldValue を許容する。
 */
export interface BugReportCreatePayload extends Required<
  Pick<BugReportInput, "description">
> {
  uid: string;
  title: string;
  stepsToReproduce: string;
  meta: BugReportMeta;
  status: Extract<BugReportStatus, "pending">;
  createdAt: FieldValue;
  updatedAt: FieldValue;
}
