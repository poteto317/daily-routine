import type { Expense } from "@/types/routine";
import {
  cancelEditingExpense,
  expenseDraftFromEditing,
  patchEditingExpense,
  patchExpenseFormDraft,
  startEditingExpense,
} from "../expenseFormModels";

const sampleExpense: Expense = {
  id: "e1",
  amount: 1200,
  date: "2026-12-01",
  categoryId: "food",
  createdAt: "2026-12-01T00:00:00.000Z",
};
describe("editingExpense 契約", () => {
  it("start は 4 フィールドを同時に置換する", () => {
    expect(startEditingExpense(sampleExpense)).toEqual({
      id: "e1",
      amount: "1200",
      date: "2026-12-01",
      categoryId: "food",
    });
  });

  it("patch は変えるキーだけマージし、undefined では date を消さない", () => {
    const prev = startEditingExpense(sampleExpense);
    const patched = patchEditingExpense(prev, {
      amount: "999",
      date: undefined,
    });

    expect(patched).toEqual({
      id: "e1",
      amount: "999",
      date: "2026-12-01",
      categoryId: "food",
    });
  });

  it("cancel は id のみ null にし amount/date/categoryId を残す", () => {
    const prev = startEditingExpense(sampleExpense);
    expect(cancelEditingExpense(prev)).toEqual({
      id: null,
      amount: "1200",
      date: "2026-12-01",
      categoryId: "food",
    });
  });

  it("editing から draft へは amount と categoryId だけを写し date は含めない", () => {
    expect(expenseDraftFromEditing(startEditingExpense(sampleExpense))).toEqual(
      {
        amount: "1200",
        categoryId: "food",
      },
    );
  });

  it("draft の patch は undefined のキーで残りのフィールドを消さない", () => {
    expect(
      patchExpenseFormDraft(
        { amount: "1200", categoryId: "food" },
        { amount: "999", categoryId: undefined },
      ),
    ).toEqual({
      amount: "999",
      categoryId: "food",
    });
  });
});
