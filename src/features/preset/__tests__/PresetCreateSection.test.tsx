import { createRoutine } from "./presetFixtures";
import { fireEvent, render, screen } from "@testing-library/react";
import { PresetCreateSection } from "../components/PresetCreateSection";

const routine = createRoutine();

const defaultProps = {
  isCreating: true,
  newPresetName: "",
  newPresetDescription: "",
  sourceDay: null,
  onToggleCreating: jest.fn(),
  onChangeName: jest.fn(),
  onChangeDescription: jest.fn(),
  onSelectSourceDay: jest.fn(),
  onCreatePreset: jest.fn(),
};

describe("PresetCreateSection", () => {
  it("未選択または空曜日では作成を無効にする", () => {
    const { rerender } = render(
      <PresetCreateSection {...defaultProps} currentRoutines={[routine]} />,
    );
    expect(
      screen.getByRole("button", { name: "プリセットを作成" }),
    ).toBeDisabled();

    rerender(
      <PresetCreateSection
        {...defaultProps}
        newPresetName="朝"
        sourceDay={0}
        currentRoutines={[routine]}
      />,
    );
    expect(
      screen.getByRole("button", { name: "プリセットを作成" }),
    ).toBeDisabled();
  });

  it("曜日を単一選択し、対象があれば作成可能にする", () => {
    const onSelectSourceDay = jest.fn();
    const { rerender } = render(
      <PresetCreateSection
        {...defaultProps}
        newPresetName="朝"
        currentRoutines={[routine]}
        onSelectSourceDay={onSelectSourceDay}
      />,
    );

    fireEvent.click(screen.getByRole("radio", { name: "月" }));
    expect(onSelectSourceDay).toHaveBeenCalledWith(1);

    rerender(
      <PresetCreateSection
        {...defaultProps}
        newPresetName="朝"
        sourceDay={1}
        currentRoutines={[routine]}
      />,
    );
    expect(
      screen.getByRole("button", { name: "プリセットを作成" }),
    ).toBeEnabled();
  });
});
