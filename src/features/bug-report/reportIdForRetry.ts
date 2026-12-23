import type { BugReportInput } from "./types";

type Pending = { key: string; reportId: string };

/**
 * 失敗した報告の文書 ID を覚えておき、同じ利用者が同じ内容を送り直すときに使い回す。
 * 失敗と表示した送信が実は届いていても、二重に登録されないようにする。
 */
export const createReportIdForRetry = (createId: () => string) => {
  let pending: Pending | null = null;

  return {
    get: (uid: string, input: BugReportInput): string => {
      const key = JSON.stringify([
        uid,
        input.title,
        input.description,
        input.stepsToReproduce,
      ]);
      if (pending?.key !== key) pending = { key, reportId: createId() };
      return pending.reportId;
    },
    /**
     * 送信が終わったら呼ぶ。次は同じ内容でも新しい報告にする。
     * 先に始めた送信が後から終わることがあるので、別の報告の ID は消さない
     */
    clear: (reportId: string): void => {
      if (pending?.reportId === reportId) pending = null;
    },
  };
};
