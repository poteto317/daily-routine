import { renderHook } from "@testing-library/react";

jest.mock("../page/weightPageActionBindings", () => ({
  createWeightPageActionBindings: jest.fn(),
}));

jest.mock("../page/weightTrackerStateResult", () => ({
  createWeightTrackerStateResult: jest.fn(),
}));

jest.mock("../page/useWeightTrackerMutationActions", () => ({
  useWeightTrackerMutationActions: jest.fn(),
}));

jest.mock("../page/useWeightTrackerDataState", () => ({
  useWeightTrackerDataState: jest.fn(),
}));

jest.mock("../page/useWeightTrackerFormState", () => ({
  useWeightTrackerFormState: jest.fn(),
}));

import { createWeightPageActionBindings } from "../page/weightPageActionBindings";
import { createWeightTrackerStateResult } from "../page/weightTrackerStateResult";
import { useWeightTrackerMutationActions } from "../page/useWeightTrackerMutationActions";
import { useWeightTrackerDataState } from "../page/useWeightTrackerDataState";
import { useWeightTrackerFormState } from "../page/useWeightTrackerFormState";
import { useWeightTrackerState } from "../page/useWeightTrackerState";

describe("useWeightTrackerState", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    const dataState = {
      initialTodayRecord: null,
      recentRecords: [],
      setRecentRecords: jest.fn(),
      setTodayRecord: jest.fn(),
      today: "2024-01-12",
      todayRecord: null,
    };
    const formState = {
      notesInput: "",
      showForm: false,
      weightInput: "",
      handleCancelForm: jest.fn(),
      setNotesInput: jest.fn(),
      setShowForm: jest.fn(),
      setWeightInput: jest.fn(),
    };
    const actionBindings = { bound: true };
    const actionState = {
      handleDeleteRecord: jest.fn(),
      handleSaveWeight: jest.fn(),
    };
    const resultState = { composed: true };

    (useWeightTrackerDataState as jest.Mock).mockReturnValue(dataState);
    (useWeightTrackerFormState as jest.Mock).mockReturnValue(formState);
    (createWeightPageActionBindings as jest.Mock).mockReturnValue(
      actionBindings,
    );
    (useWeightTrackerMutationActions as jest.Mock).mockReturnValue(actionState);
    (createWeightTrackerStateResult as jest.Mock).mockReturnValue(resultState);
  });

  it("data/form/actions/result を compose する", () => {
    const { result } = renderHook(() => useWeightTrackerState());

    expect(useWeightTrackerFormState).toHaveBeenCalledWith(
      expect.objectContaining({
        initialTodayRecord: null,
        getTodayWeightRecord: expect.any(Function),
      }),
    );
    expect(createWeightPageActionBindings).toHaveBeenCalledWith(
      expect.objectContaining({
        weightInput: "",
        notesInput: "",
      }),
    );
    // 描画時の today は表示（結果）にだけ渡し、保存の経路（action の束）には渡さない
    expect(
      (createWeightPageActionBindings as jest.Mock).mock.calls[0][0],
    ).not.toHaveProperty("today");
    expect(useWeightTrackerMutationActions).toHaveBeenCalledWith({
      bound: true,
    });
    expect(createWeightTrackerStateResult).toHaveBeenCalledWith(
      expect.objectContaining({
        today: "2024-01-12",
        todayRecord: null,
        recentRecords: [],
      }),
    );
    expect(result.current).toEqual({ composed: true });
  });
});
