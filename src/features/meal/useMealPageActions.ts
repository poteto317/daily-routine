import type { MealPageActionBindings } from "./mealPageActionBindings";
import { createMealPageActionsResult } from "./mealPageActionsResult";
import { useMealPageMutationActions } from "./useMealPageMutationActions";

export const useMealPageActions = (params: MealPageActionBindings) => {
  const { handleAddMeal, handleDeleteMeal } =
    useMealPageMutationActions(params);

  return createMealPageActionsResult({
    handleAddMeal,
    handleDeleteMeal,
  });
};
