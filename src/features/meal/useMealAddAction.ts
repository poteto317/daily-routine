import type { MealPageActionBindings } from "./mealPageActionBindings";
import { useCallback } from "react";
import { addMealRecord, getMealHistory, getTodayMealRecords } from "./storage";
import { createMealAddHandler } from "./mealPageStateActions";
import { getTodayDateString } from "./utils/mealFormat";

export const useMealAddAction = ({
  mealTypeInput,
  timeInput,
  descriptionInput,
  notesInput,
  setTodayMeals,
  setRecentMeals,
  setShowForm,
  setDescriptionInput,
  setNotesInput,
}: MealPageActionBindings) => {
  return useCallback(() => {
    createMealAddHandler({
      // 保存する日付は、保存を押した時点の今日で決める。描画時の今日をハンドラに持たせると、
      // フォームを開いたまま 0 時をまたいで再描画が無いまま保存したとき、前日で保存される
      today: getTodayDateString(),
      mealTypeInput,
      timeInput,
      descriptionInput,
      notesInput,
      addMeal: addMealRecord,
      getTodayMealRecords,
      getMealHistory,
      setTodayMeals,
      setRecentMeals,
      setShowForm,
      setDescriptionInput,
      setNotesInput,
    })();
  }, [
    descriptionInput,
    mealTypeInput,
    notesInput,
    setDescriptionInput,
    setNotesInput,
    setRecentMeals,
    setShowForm,
    setTodayMeals,
    timeInput,
  ]);
};
