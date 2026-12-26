type MealPageActionsResultArgs = {
  handleAddMeal: () => void;
  handleDeleteMeal: (date: string, mealId: string) => void;
};

export const createMealPageActionsResult = ({
  handleAddMeal,
  handleDeleteMeal,
}: MealPageActionsResultArgs) => {
  return {
    handleAddMeal,
    handleDeleteMeal,
  };
};
