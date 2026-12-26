import Anthropic from "@anthropic-ai/sdk";

/** 1 回の Claude 呼び出しの上限。再試行はしない（呼び出す関数のタイムアウトに収める） */
export const CLAUDE_TIMEOUT_MS = 45_000;

/** 通常版と beta 版の応答から利用する共通項目。 */
export interface ClaudeResponse {
  stop_reason: string | null;
  content: Array<{ type: string; text?: string }>;
}

export const createClaudeClient = (apiKey: string) =>
  new Anthropic({
    apiKey,
    // 環境変数やリダイレクトで写真・キーの送信先を変えない。
    baseURL: "https://api.anthropic.com",
    authToken: null,
    // ANTHROPIC_LOG=debug の環境でも画像や本文を SDK のログに出さない。
    logLevel: "off",
    fetchOptions: { redirect: "error" },
    timeout: CLAUDE_TIMEOUT_MS,
    maxRetries: 0,
  });

// SDK の timeout は応答ヘッダーまで。本文の読み込みも打ち切るため、毎回新しい signal を渡す。
export const createClaudeRequestOptions = () => ({
  signal: AbortSignal.timeout(CLAUDE_TIMEOUT_MS),
});
