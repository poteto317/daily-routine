import { getSessionsByTemplateId } from "@/lib/storage";
import type { WorkSession } from "@/types/routine";
import {
  formatWorkSessionStatsSummary,
  formatWorkSessionTimeRange,
  getSessionHistoryMeta,
} from "../page/sessionHistoryPresentation";
import {
  EMPTY_TEMPLATE_STATS,
  getTemplateInsightCards,
  getTrendMessage,
} from "../page/templateInsightsPresentation";
import {
  formatNewWorkNameLabel,
  getTemplateStatsSummaryLabel,
  shouldShowTemplateDropdown,
} from "../page/templateInputPresentation";
import { getFilteredTemplates } from "../page/templateSearch";
import {
  getSessionCountLabel,
  getTotalTimeToday,
} from "../page/todaySummaryPresentation";
import {
  getTimerGradientClassName,
  getTimerStatusLabel,
} from "../page/timerPresentation";
import {
  findMoodOption,
  isSessionImprovement,
  isSessionNewRecord,
} from "../page/sessionHistoryMeta";
import { getWorkSessionHistory } from "../storageData";

jest.mock("../storageData", () => ({
  getWorkSessionHistory: jest.fn(),
}));

const olderSession: WorkSession = {
  id: "older",
  workTemplateId: "t1",
  workName: "設計",
  mood: "good",
  startTime: "2026-02-12T09:00:00.000Z",
  createdAt: "2026-02-12T09:00:00.000Z",
  duration: 140,
};

const newerSession: WorkSession = {
  ...olderSession,
  id: "newer",
  startTime: "2026-02-12T11:00:00.000Z",
  createdAt: "2026-02-12T11:00:00.000Z",
  duration: 130,
};

describe("work-tracker page helpers", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("合計時間を計算できる", () => {
    expect(
      getTotalTimeToday([
        { id: "s1", duration: 120 },
        { id: "s2" },
        { id: "s3", duration: 30 },
      ] as never),
    ).toBe(150);
  });

  it("テンプレートを検索して最終利用順に最大5件返す", () => {
    const templates = [
      { id: "1", name: "設計", lastUsedAt: "2026-02-10T10:00:00.000Z" },
      { id: "2", name: "設計レビュー", lastUsedAt: "2026-02-12T10:00:00.000Z" },
      { id: "3", name: "調査", lastUsedAt: "2026-02-09T10:00:00.000Z" },
      { id: "4", name: "設計メモ", lastUsedAt: "2026-02-11T10:00:00.000Z" },
      { id: "5", name: "基本設計", lastUsedAt: "2026-02-08T10:00:00.000Z" },
      { id: "6", name: "詳細設計" },
      { id: "7", name: "実装" },
    ];

    expect(getFilteredTemplates(templates as never, "設計")).toEqual([
      expect.objectContaining({ id: "2" }),
      expect.objectContaining({ id: "4" }),
      expect.objectContaining({ id: "1" }),
      expect.objectContaining({ id: "5" }),
      expect.objectContaining({ id: "6" }),
    ]);
  });

  it("新しい順の履歴で同じテンプレートの直前の回と比較する", () => {
    const otherTemplateSession: WorkSession = {
      ...olderSession,
      id: "other-template",
      workTemplateId: "t2",
      startTime: "2026-02-12T10:00:00.000Z",
      createdAt: "2026-02-12T10:00:00.000Z",
      duration: 120,
    };
    jest.mocked(getWorkSessionHistory).mockReturnValue({
      "2026-02-12": [olderSession, otherTemplateSession, newerSession],
    });

    expect(getSessionsByTemplateId("t1")).toEqual([newerSession, olderSession]);
    expect(getSessionHistoryMeta(newerSession)).toEqual(
      expect.objectContaining({
        moodOption: expect.objectContaining({ value: "good", emoji: "😊" }),
        stats: expect.objectContaining({ count: 2, bestDuration: 130 }),
        isImprovement: true,
        isNewRecord: true,
      }),
    );
    expect(getSessionHistoryMeta(olderSession).isImprovement).toBe(false);
  });

  it("気分と新記録を判定する", () => {
    expect(findMoodOption("tired")).toEqual(
      expect.objectContaining({ emoji: "😮‍💨", label: "疲れた" }),
    );
    expect(
      isSessionNewRecord(newerSession, { count: 1, bestDuration: 130 }),
    ).toBe(false);
    expect(
      isSessionNewRecord(
        { ...newerSession, duration: undefined },
        {
          count: 2,
          bestDuration: 0,
        },
      ),
    ).toBe(true);
  });

  it.each([
    [130, "あり", true],
    [140, "なし", false],
    [150, "なし", false],
  ])("直前が140秒で今回は%d秒なら改善%s", (duration, _label, expected) => {
    const session = { ...newerSession, duration };

    expect(isSessionImprovement(session, [session, olderSession])).toBe(
      expected,
    );
  });

  it("今回が最も古い記録で、直前の記録がなければ改善なしと判定する", () => {
    expect(isSessionImprovement(newerSession, [newerSession])).toBe(false);
  });

  it("今回の記録が履歴になければ、先頭の記録と比べずに改善なしと判定する", () => {
    expect(isSessionImprovement(newerSession, [olderSession])).toBe(false);
  });

  it("所要時間が未設定の場合は既存の補完規則で比較する", () => {
    const session = { ...newerSession, duration: undefined };
    const previous = { ...olderSession, duration: undefined };

    expect(isSessionImprovement(session, [session, previous])).toBe(true);
  });

  it("時間範囲を整形できる", () => {
    expect(
      formatWorkSessionTimeRange(
        "2026-02-12T09:00:00.000+09:00",
        "2026-02-12T10:30:00.000+09:00",
      ),
    ).toBe("09:00 - 10:30");
    expect(formatWorkSessionTimeRange("2026-02-12T09:00:00.000+09:00")).toBe(
      "09:00",
    );
  });

  it("統計サマリー文言を整形できる", () => {
    expect(
      formatWorkSessionStatsSummary({
        bestDuration: "01:20",
        averageDuration: "01:40",
        count: 3,
      }),
    ).toBe("ベスト: 01:20 / 平均: 01:40 / 回数: 3回");
  });

  it("テンプレート入力関連のラベルを返す", () => {
    expect(shouldShowTemplateDropdown(true, "設計")).toBe(true);
    expect(shouldShowTemplateDropdown(true, "")).toBe(false);
    expect(getTemplateStatsSummaryLabel(4, "01:20")).toBe(
      "4回 | ベスト: 01:20",
    );
    expect(formatNewWorkNameLabel("新規作業")).toBe("「新規作業」");
  });

  it("タイマーとサマリーの文言を返す", () => {
    expect(getTimerStatusLabel(true)).toBe("⏱️ 作業中...");
    expect(getTimerStatusLabel(false)).toBe("⏸️ 停止中");
    expect(getTimerGradientClassName(true)).toBe("from-green-500 to-teal-500");
    expect(getTimerGradientClassName(false)).toBe(
      "from-blue-500 to-indigo-500",
    );
    expect(getSessionCountLabel(2)).toBe("2 セッション");
  });

  it("インサイトカードを構築できる", () => {
    const formatDuration = (seconds: number) => `${seconds}s`;
    expect(
      getTemplateInsightCards(
        {
          count: 2,
          averageDuration: 95.5,
          bestDuration: 80,
          latestDuration: 100,
          trend: "stable",
        },
        formatDuration,
      ),
    ).toEqual([
      expect.objectContaining({ id: "count", value: "2" }),
      expect.objectContaining({ id: "best", value: "80s" }),
      expect.objectContaining({ id: "average", value: "96s" }),
    ]);
  });

  it("トレンドメッセージを条件ごとに返す", () => {
    expect(
      getTrendMessage({
        stats: {
          ...EMPTY_TEMPLATE_STATS,
          trend: "improving",
          averageDuration: 120,
        },
        elapsedTime: 100,
      }),
    ).toEqual(
      expect.objectContaining({
        icon: "📈",
        message: "改善傾向！ベスト記録に近づいています",
      }),
    );

    expect(
      getTrendMessage({
        stats: {
          ...EMPTY_TEMPLATE_STATS,
          trend: "declining",
          averageDuration: 100,
          bestDuration: 80,
        },
        elapsedTime: 120,
      }),
    ).toEqual(
      expect.objectContaining({
        icon: "📉",
        message: "平均より時間がかかっています",
      }),
    );

    expect(
      getTrendMessage({
        stats: {
          ...EMPTY_TEMPLATE_STATS,
          trend: "stable",
          averageDuration: 100,
          bestDuration: 80,
        },
        elapsedTime: 70,
      }),
    ).toEqual(expect.objectContaining({ icon: "🎉", message: "新記録達成！" }));

    expect(
      getTrendMessage({
        stats: {
          ...EMPTY_TEMPLATE_STATS,
          trend: "declining",
          averageDuration: 100,
          bestDuration: 80,
        },
        elapsedTime: 90,
      }),
    ).toBeNull();
  });
});
