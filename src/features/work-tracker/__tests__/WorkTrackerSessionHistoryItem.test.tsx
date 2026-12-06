import { render, screen } from "@testing-library/react";
import type { WorkSession } from "@/types/routine";
import { WorkTrackerSessionHistoryItem } from "../page/components/WorkTrackerSessionHistoryItem";
import { getWorkSessionHistory } from "../storageData";

jest.mock("../storageData", () => ({
  getWorkSessionHistory: jest.fn(),
}));

const makeSession = (
  id: string,
  hour: string,
  duration: number,
): WorkSession => ({
  id,
  workTemplateId: "t1",
  workName: "設計",
  mood: "good",
  startTime: `2026-02-12T${hour}:00:00.000Z`,
  createdAt: `2026-02-12T${hour}:00:00.000Z`,
  duration,
});

const renderHistoryItem = (session: WorkSession, history: WorkSession[]) => {
  jest.mocked(getWorkSessionHistory).mockReturnValue({ "2026-02-12": history });
  render(
    <WorkTrackerSessionHistoryItem
      session={session}
      onDeleteSession={jest.fn()}
    />,
  );
};

describe("WorkTrackerSessionHistoryItem のバッジ", () => {
  const latest = makeSession("latest", "11", 130);
  const previous = makeSession("previous", "10", 140);

  it("最短かつ直前より速い回には新記録だけを表示する", () => {
    renderHistoryItem(latest, [previous, latest]);

    expect(screen.getByText("🎉 新記録")).toBeInTheDocument();
    expect(screen.queryByText("📈 改善")).not.toBeInTheDocument();
  });

  it("最短には届かないが直前より速い回には改善だけを表示する", () => {
    const personalBest = makeSession("best", "09", 120);
    renderHistoryItem(latest, [personalBest, previous, latest]);

    expect(screen.getByText("📈 改善")).toBeInTheDocument();
    expect(screen.queryByText("🎉 新記録")).not.toBeInTheDocument();
  });

  it("履歴が一件の場合はどちらのバッジも表示しない", () => {
    renderHistoryItem(latest, [latest]);

    expect(screen.queryByText("🎉 新記録")).not.toBeInTheDocument();
    expect(screen.queryByText("📈 改善")).not.toBeInTheDocument();
  });
});
