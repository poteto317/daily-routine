import type { AppSettings } from "@/types/routine";

type SavedVisibility = AppSettings["visibleFeatures"];
export type VisibleFeaturesState = Required<NonNullable<SavedVisibility>>;

/** 古い設定にない機能は表示し、明示されたfalseを残す。 */
export const resolveVisibleFeatures = (
  saved?: SavedVisibility,
): VisibleFeaturesState => ({
  journal: saved?.journal ?? true,
  weeklyLog: saved?.weeklyLog ?? true,
  calendar: saved?.calendar ?? true,
  statistics: saved?.statistics ?? true,
  pomodoro: saved?.pomodoro ?? true,
  worktracker: saved?.worktracker ?? true,
  weightTracker: saved?.weightTracker ?? true,
  workoutTracker: saved?.workoutTracker ?? true,
  meal: saved?.meal ?? true,
  budget: saved?.budget ?? true,
  shoppingList: saved?.shoppingList ?? true,
  weather: saved?.weather ?? true,
  preset: saved?.preset ?? true,
  todoLists: saved?.todoLists ?? true,
  syncManagement: saved?.syncManagement ?? true,
  testMatrix: saved?.testMatrix ?? true,
  accountAdmin: saved?.accountAdmin ?? true,
});
