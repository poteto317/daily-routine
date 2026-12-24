import type { BugReportContentSource } from "../buildIssueContent";

export const createReport = (): BugReportContentSource => ({
  uid: "user-secret-uid",
  title: "保存できない",
  description: "保存ボタンを押しても反応しない",
  stepsToReproduce: "1. 設定を開く\n2. 保存を押す",
  meta: {
    appVersion: "0.1.0",
    userAgent: "Mozilla/5.0 SecretAgent",
    url: "/settings",
    locale: "ja-JP",
    timezone: "Asia/Tokyo",
    createdAtClient: "2026-06-01T00:00:00.000Z",
  },
});
