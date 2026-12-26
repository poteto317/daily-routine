import { renderHook } from "@testing-library/react";

jest.mock("../useMealPageMutationActions", () => ({
  useMealPageMutationActions: jest.fn(),
}));

jest.mock("../mealPageActionsResult", () => ({
  createMealPageActionsResult: jest.fn(),
}));

import { createMealPageActionsResult } from "../mealPageActionsResult";
import { useMealPageMutationActions } from "../useMealPageMutationActions";
import { useMealPageActions } from "../useMealPageActions";

describe("useMealPageActions", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("mutation hook に委譲して結果を組み立てる", () => {
    const addAction = jest.fn();
    const deleteAction = jest.fn();
    const resultShape = { composed: true };
    (useMealPageMutationActions as jest.Mock).mockReturnValue({
      handleAddMeal: addAction,
      handleDeleteMeal: deleteAction,
    });
    (createMealPageActionsResult as jest.Mock).mockReturnValue(resultShape);

    const params = {
      mealTypeInput: "lunch" as const,
      timeInput: "12:00",
      descriptionInput: "ramen",
      notesInput: "spicy",
      setTodayMeals: jest.fn(),
      setRecentMeals: jest.fn(),
      setShowForm: jest.fn(),
      setDescriptionInput: jest.fn(),
      setNotesInput: jest.fn(),
    };
    const { result } = renderHook(() => useMealPageActions(params));

    expect(useMealPageMutationActions).toHaveBeenCalledWith(
      expect.objectContaining({
        mealTypeInput: "lunch",
        timeInput: "12:00",
        descriptionInput: "ramen",
        notesInput: "spicy",
        setTodayMeals: params.setTodayMeals,
        setRecentMeals: params.setRecentMeals,
      }),
    );
    // 保存する日付は保存の時点で決めるので、描画時の today は渡さない
    expect(
      (useMealPageMutationActions as jest.Mock).mock.calls[0][0],
    ).not.toHaveProperty("today");
    expect(createMealPageActionsResult).toHaveBeenCalledWith({
      handleAddMeal: addAction,
      handleDeleteMeal: deleteAction,
    });
    expect(result.current).toBe(resultShape);
  });
});
