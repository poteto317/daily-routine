import {
  createExpenseFormCloseHandler,
  createExpenseFormOpenHandler,
} from "../budgetFormActions";

jest.mock("../budgetViewStateActions", () => ({
  createOpenedExpenseFormState: jest.fn(),
}));

jest.mock("../stateActions", () => ({
  closeExpenseInputForm: jest.fn(),
}));

import { createOpenedExpenseFormState } from "../budgetViewStateActions";
import { closeExpenseInputForm } from "../stateActions";

describe("budgetFormActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("支出フォーム open/close handler を構築する", () => {
    const setShowExpenseForm = jest.fn();
    const patchExpenseDraft = jest.fn();

    createExpenseFormCloseHandler({
      setShowExpenseForm,
      patchExpenseDraft,
    })();
    expect(closeExpenseInputForm).toHaveBeenCalledWith({
      setShowExpenseForm,
      patchExpenseDraft,
    });

    (createOpenedExpenseFormState as jest.Mock).mockReturnValue({
      showExpenseForm: true,
    });
    createExpenseFormOpenHandler({ setShowExpenseForm })();
    expect(setShowExpenseForm).toHaveBeenCalledWith(true);
  });
});
