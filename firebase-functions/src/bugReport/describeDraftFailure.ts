import { describeClaudeFailure } from "../claude/describeClaudeFailure";
import { IssueDraftError } from "./draftIssueWithClaude";

/** 整形の失敗理由をログ用の短い文字列にする。エラーメッセージ本文は含めない。 */
export const describeDraftFailure = (error: unknown): string =>
  error instanceof IssueDraftError
    ? error.reason
    : describeClaudeFailure(error);
