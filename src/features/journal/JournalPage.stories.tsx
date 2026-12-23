import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, within } from "storybook/test";
import { JournalPage } from "./JournalPage";
import { saveJournalHistory } from "./storage";
import { getTodayDateString } from "./utils/journalDate";
import { addDays } from "./weekly/weeklyLogWeek";
import type { JournalHistory } from "@/types/routine";

// JournalPage は useJournalPageState() を内部で呼び出す。
// localStorage（journal-history キー）からデータを読み込む。
// beforeEach で saveJournalHistory() を使いデータを設定する。

const meta = {
  title: "Features/Journal/JournalPage",
  component: JournalPage,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof JournalPage>;

export default meta;
type Story = StoryObj<typeof meta>;

// 今週の一覧と過去のカレンダーの両方に出るように、今日と 1 週間前の記録を作る
const today = getTodayDateString();
const lastWeek = addDays(today, -7);

const sampleEntry = (
  id: string,
  date: string,
  title: string,
  content: string,
) => ({
  id,
  date,
  title,
  content,
  createdAt: `${date}T22:00:00+09:00`,
  updatedAt: `${date}T22:00:00+09:00`,
});

const sampleHistory: JournalHistory = {
  [today]: [
    sampleEntry(
      "j-1",
      today,
      "今日の振り返り",
      "Storybookのストーリーを整備した。UI カバレッジが増えてよかった。",
    ),
  ],
  [lastWeek]: [
    sampleEntry("j-2", lastWeek, "先週のメモ", "新機能の実装を開始した。"),
  ],
};

export const Default: Story = {
  beforeEach() {
    saveJournalHistory({});
    return () => saveJournalHistory({});
  },
};

export const WithEntries: Story = {
  beforeEach() {
    saveJournalHistory(sampleHistory);
    return () => saveJournalHistory({});
  },
};

/** ➕ボタンをクリック → 日記入力フォームが開く */
export const ClickAdd: Story = {
  beforeEach() {
    saveJournalHistory({});
    return () => saveJournalHistory({});
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const addButton = canvas.getByRole("button", { name: "➕" });
    await userEvent.click(addButton);
    expect(canvas.getByRole("textbox")).toBeTruthy();
  },
};
