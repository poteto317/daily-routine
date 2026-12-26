import { createWeightTrackerActionsResult } from "../page/weightTrackerActionsResult";

describe("createWeightTrackerActionsResult", () => {
  it("weight tracker action hook の公開 shape を組み立てる", () => {
    const handleSaveWeight = jest.fn();
    const handleDeleteRecord = jest.fn();

    const result = createWeightTrackerActionsResult({
      handleDeleteRecord,
      handleSaveWeight,
    });

    expect(result).toEqual({
      handleDeleteRecord,
      handleSaveWeight,
    });
  });
});
