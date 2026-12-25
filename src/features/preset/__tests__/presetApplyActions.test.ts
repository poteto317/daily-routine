import { createTestPreset } from "./presetFixtures";
import { createPresetApplyHandler } from "../presetApplyActions";

jest.mock("../presetApplyWorkflow", () => ({
  applyPresetSelection: jest.fn(),
}));
import { applyPresetSelection } from "../presetApplyWorkflow";

const preset = createTestPreset();

describe("createPresetApplyHandler", () => {
  let alertSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    alertSpy = jest.spyOn(window, "alert").mockImplementation(() => undefined);
  });

  afterEach(() => {
    alertSpy.mockRestore();
  });

  it("適用成功時だけ選択stateをリセットする", () => {
    (applyPresetSelection as jest.Mock)
      .mockReturnValueOnce({
        applied: false,
        presetName: null,
        failureReason: "preset-not-found",
      })
      .mockReturnValueOnce({
        applied: true,
        presetName: preset.name,
        failureReason: null,
      });
    const setSelectedPresetId = jest.fn();
    const setSelectedDays = jest.fn();
    const applyHandler = createPresetApplyHandler({
      currentRoutines: [],
      presets: [preset],
      selectedPresetId: preset.id,
      selectedDays: new Set([1]),
      onApplyPreset: jest.fn(),
      setSelectedPresetId,
      setSelectedDays,
    });

    applyHandler();
    expect(setSelectedPresetId).not.toHaveBeenCalled();

    applyHandler();
    expect(setSelectedPresetId).toHaveBeenCalledWith(null);
    expect(setSelectedDays).toHaveBeenCalledWith(new Set());
  });

  it("適用workflowの入力不足をhandler層で通知する", () => {
    (applyPresetSelection as jest.Mock).mockReturnValue({
      applied: false,
      presetName: null,
      failureReason: "invalid-selection",
    });

    createPresetApplyHandler({
      currentRoutines: [],
      presets: [preset],
      selectedPresetId: null,
      selectedDays: new Set(),
      onApplyPreset: jest.fn(),
      setSelectedPresetId: jest.fn(),
      setSelectedDays: jest.fn(),
    })();

    expect(window.alert).toHaveBeenCalledTimes(1);
  });

  it("確認を取り消したときは通知せず、選択も残す", () => {
    (applyPresetSelection as jest.Mock).mockReturnValue({
      applied: false,
      presetName: null,
      failureReason: "cancelled",
    });
    const setSelectedPresetId = jest.fn();
    const setSelectedDays = jest.fn();

    createPresetApplyHandler({
      currentRoutines: [],
      presets: [preset],
      selectedPresetId: preset.id,
      selectedDays: new Set([1]),
      onApplyPreset: jest.fn(),
      setSelectedPresetId,
      setSelectedDays,
    })();

    expect(window.alert).not.toHaveBeenCalled();
    expect(setSelectedPresetId).not.toHaveBeenCalled();
    expect(setSelectedDays).not.toHaveBeenCalled();
  });

  it("置き換え前の確認には曜日名・件数・プリセット名を出す", () => {
    (applyPresetSelection as jest.Mock).mockImplementation(
      ({ confirmReplace }) => {
        confirmReplace({
          presetName: "{days}の朝",
          days: [1, 7],
          routineCount: 3,
        });
        return {
          applied: false,
          presetName: null,
          failureReason: "cancelled",
        };
      },
    );
    const confirmSpy = jest.spyOn(window, "confirm").mockReturnValue(false);

    createPresetApplyHandler({
      currentRoutines: [],
      presets: [preset],
      selectedPresetId: preset.id,
      selectedDays: new Set([1, 7]),
      onApplyPreset: jest.fn(),
      setSelectedPresetId: jest.fn(),
      setSelectedDays: jest.fn(),
    })();

    expect(confirmSpy).toHaveBeenCalledWith(
      "月・祝 のルーティン 3件を削除して、「{days}の朝」に置き換えます。よろしいですか？",
    );
    confirmSpy.mockRestore();
  });
});
