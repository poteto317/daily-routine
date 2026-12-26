import type { BugReportContentSource } from "./buildIssueContent";

/**
 * 不具合報告の処理状態。
 * - pending: クライアント作成直後（未処理）
 * - processing: Cloud Functions が処理中
 * - issued: かんばんアイテム作成済み
 * - error: 処理上限に達した、または Issue 化に失敗
 */
export type BugReportStatus = "pending" | "processing" | "issued" | "error";

/**
 * Firestore `bugReports/{reportId}` ドキュメントの `images` 要素の型（サーバ側）。
 */
export interface BugReportImageRef {
  path: string;
  contentType: string;
  size: number;
}

/**
 * processBugReport が処理対象とする不具合報告（firebase 非依存の構造型）。
 *
 * 注意: ロック判定で使う processingAt は Firestore 上 Timestamp 型のため、
 * この構造体には含めない。期限付きロックの取得可否判定は claimProcessing dep
 * （claimBugReportProcessing 側で Timestamp → ms 変換して canClaimProcessing に渡す）
 * に委譲する。これにより firebase 依存をコアロジックから排除している。
 */
export interface ProcessableBugReport extends BugReportContentSource {
  status: BugReportStatus;
  issueNumber?: number;
}
