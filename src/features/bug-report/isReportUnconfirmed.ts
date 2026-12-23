import { TimeoutError } from "@/lib/withTimeout";

/**
 * 画像なしの送信の失敗が、届いたか分からないもの（時間切れや通信の切断）か。
 * 画像付きは、送り直すと二重に登録され得るので含めない。エラーのコードに functions/ が付くため、下の比較には一致しない。
 */
export const isReportUnconfirmed = (error: unknown): boolean => {
  if (error instanceof TimeoutError) return true;
  const code = (error as { code?: unknown } | null)?.code;
  return code === "unavailable" || code === "deadline-exceeded";
};
