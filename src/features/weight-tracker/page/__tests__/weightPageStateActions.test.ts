import * as actions from "../weightPageStateActions";

describe("weightPageStateActions re-exports", () => {
  it("all form and mutation actions are exported", () => {
    expect(actions.createCancelWeightFormHandler).toBeDefined();
    expect(actions.createDeleteWeightHandler).toBeDefined();
    expect(actions.createSaveWeightHandler).toBeDefined();
  });
});
