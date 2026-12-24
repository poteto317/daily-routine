import { createRoutine } from "./presetFixtures";
import { render, screen } from "@testing-library/react";
import { PresetSourceRoutinePreview } from "../components/PresetSourceRoutinePreview";

const routine = createRoutine();

describe("PresetSourceRoutinePreview", () => {
  it("選択曜日のルーティンを操作要素なしで表示する", () => {
    render(
      <PresetSourceRoutinePreview
        routines={[routine]}
        emptyLabel="ルーティンがありません"
      />,
    );

    expect(screen.getByText(/朝食/)).toBeInTheDocument();
    expect(screen.getByText("07:00")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("対象ルーティンがなければ空表示文言を返す", () => {
    render(
      <PresetSourceRoutinePreview
        routines={[]}
        emptyLabel="ルーティンがありません"
      />,
    );

    expect(screen.getByText("ルーティンがありません")).toBeInTheDocument();
  });
});
