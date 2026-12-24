import { checkImportTransfer } from "./importTransferCases";

jest.mock("../state/dataTransferHelpers", () => ({
  getSelectedTypeLabels: jest.fn(() => ["設定"]),
  importSelectedData: jest.fn(),
}));

import { useImportTransferState } from "../state/useImportTransferState";

describe("useImportTransferState", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.spyOn(window, "confirm").mockReturnValue(true);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  checkImportTransfer(useImportTransferState);
});
