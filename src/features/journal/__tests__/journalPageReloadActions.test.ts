import { checkJournalReload } from "./journalReloadCase";
import { createLoadJournalDataAction } from "../journalPageReloadActions";

jest.mock("../journalViewStateActions", () => ({
  createReloadedJournalViewState: jest.fn(),
}));

jest.mock("../storage", () => ({
  getJournalHistory: jest.fn(),
  getTodayJournalEntry: jest.fn(),
}));

describe("journalPageReloadActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("load action が storage と view state をつないで setter に反映する（日付は null に戻す）", () => {
    checkJournalReload(createLoadJournalDataAction);
  });
});
