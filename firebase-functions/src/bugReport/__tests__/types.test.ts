import type { BugReportImageRef, ProcessableBugReport } from "../types";

/**
 * 型定義の契約をコンパイル時に検証するためのテスト。
 * 実行時のアサーションは最小限だが、TypeScript の型チェックが本体。
 * 失敗時は `npx tsc --noEmit` で検出される。
 */

describe("ProcessableBugReport 型契約", () => {
  it("ProcessableBugReport には processingAt フィールドが存在しない（firebase 非依存）", () => {
    // 型レベルで processingAt キーを含まないことを検証。
    // 'processingAt' in ProcessableBugReport が型エラーになる形では書けないので、
    // keyof で表現可能なキーから除外されていることを確認する。
    type Keys = keyof ProcessableBugReport;
    type HasProcessingAt = "processingAt" extends Keys ? true : false;
    const hasProcessingAt: HasProcessingAt = false;
    expect(hasProcessingAt).toBe(false);
  });

  it("images は省略可能で、画像の参照の配列をそのまま代入できる", () => {
    const withoutImages: ProcessableBugReport = {
      uid: "u1",
      description: "desc",
      status: "pending",
    };
    const images: BugReportImageRef[] = [
      { path: "bugReports/u1/r1/a.png", contentType: "image/png", size: 123 },
    ];
    const processable: ProcessableBugReport = { ...withoutImages, images };
    expect(processable.images).toEqual(images);
  });
});
