import type { MealPageActionBindings } from "./mealPageActionBindings";
import { createMealPageMutationActionsResult } from "./mealPageMutationActionsResult";
import { useMealAddAction } from "./useMealAddAction";
import { useMealDeleteAction } from "./useMealDeleteAction";

export const useMealPageMutationActions = (params: MealPageActionBindings) => {
  const { setTodayMeals, setRecentMeals } = params;
  const handleAddMeal = useMealAddAction(params);
  const handleDeleteMeal = useMealDeleteAction({
    setTodayMeals,
    setRecentMeals,
  });

  return createMealPageMutationActionsResult({
    handleAddMeal,
    handleDeleteMeal,
  });
};
