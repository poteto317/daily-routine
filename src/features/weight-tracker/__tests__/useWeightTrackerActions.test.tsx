import { renderHook } from "@testing-library/react";

jest.mock("../page/useWeightTrackerMutationActions", () => ({
  useWeightTrackerMutationActions: jest.fn(),
}));

jest.mock("../page/weightTrackerActionsResult", () => ({
  createWeightTrackerActionsResult: jest.fn(),
}));

import { useWeightTrackerActions } from "../page/useWeightTrackerActions";
import { useWeightTrackerMutationActions } from "../page/useWeightTrackerMutationActions";
import { createWeightTrackerActionsResult } from "../page/weightTrackerActionsResult";

describe("useWeightTrackerActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("mutation hook の結果を公開 shape に委譲する", () => {
    const saveAction = jest.fn();
    const deleteAction = jest.fn();
    const resultShape = { composed: true };
    (useWeightTrackerMutationActions as jest.Mock).mockReturnValue({
      handleSaveWeight: saveAction,
      handleDeleteRecord: deleteAction,
    });
    (createWeightTrackerActionsResult as jest.Mock).mockReturnValue(
      resultShape,
    );

    const params = {
      weightInput: "69.5",
      notesInput: "memo",
      setTodayRecord: jest.fn(),
      setWeightInput: jest.fn(),
      setNotesInput: jest.fn(),
      setShowForm: jest.fn(),
      setRecentRecords: jest.fn(),
    };
    const { result } = renderHook(() => useWeightTrackerActions(params));

    expect(useWeightTrackerMutationActions).toHaveBeenCalledWith(
      expect.objectContaining({
        weightInput: "69.5",
        notesInput: "memo",
        setShowForm: params.setShowForm,
      }),
    );
    // 保存する日付は保存の時点で決めるので、描画時の today は渡さない
    expect(
      (useWeightTrackerMutationActions as jest.Mock).mock.calls[0][0],
    ).not.toHaveProperty("today");
    expect(createWeightTrackerActionsResult).toHaveBeenCalledWith({
      handleDeleteRecord: deleteAction,
      handleSaveWeight: saveAction,
    });
    expect(result.current).toBe(resultShape);
  });
});
