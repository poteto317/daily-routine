import { createWorkTrackerSessionActionsResult } from "../page/workTrackerSessionActionsResult";

describe("createWorkTrackerSessionActionsResult", () => {
  it("session action handlers を公開 shape に載せる", () => {
    const handleCancelSession = jest.fn();
    const handleDeleteSession = jest.fn();
    const handleSaveSession = jest.fn();

    expect(
      createWorkTrackerSessionActionsResult({
        handleCancelSession,
        handleDeleteSession,
        handleSaveSession,
      }),
    ).toEqual({
      handleCancelSession,
      handleDeleteSession,
      handleSaveSession,
    });
  });
});
