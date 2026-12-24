import type { MealPageActionBindings } from "./mealPageActionBindings";
import { createMealPageActionsResult } from "./mealPageActionsResult";
import { useMealPageMutationActions } from "./useMealPageMutationActions";
import { useMealPageReloadAction } from "./useMealPageReloadAction";

export const useMealPageActions = (params: MealPageActionBindings) => {
  const { setTodayMeals, setRecentMeals } = params;
  const { reloadMeals } = useMealPageReloadAction({
    setTodayMeals,
    setRecentMeals,
  });
  const { handleAddMeal, handleDeleteMeal } =
    useMealPageMutationActions(params);

  return createMealPageActionsResult({
    handleAddMeal,
    handleDeleteMeal,
    reloadMeals,
  });
};
