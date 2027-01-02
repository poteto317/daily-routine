import { createJournalPageReloadActionResult } from "../journalPageReloadActionResult";

describe("createJournalPageReloadActionResult", () => {
  it("loadData と loadEntries を公開 shape に載せる", () => {
    const loads = { loadData: jest.fn(), loadEntries: jest.fn() };

    expect(createJournalPageReloadActionResult(loads)).toEqual(loads);
  });
});
