import texts from "../locales/ja.json";
import { type AppSettings } from "@/types/routine";

type ThemeMode = AppSettings["theme"];
type SwipeAction = AppSettings["swipeAction"];

export type AppearanceOption<T> = {
  value: T;
  title: string;
  description: string;
};

const { themeOptions, swipeActionOptions } = texts.appearance;

export const THEME_OPTIONS: AppearanceOption<ThemeMode>[] = [
  { value: "light", ...themeOptions.light },
  { value: "dark", ...themeOptions.dark },
  { value: "auto", ...themeOptions.auto },
];

export const SWIPE_ACTION_OPTIONS: AppearanceOption<SwipeAction>[] = [
  { value: "delete", ...swipeActionOptions.delete },
  { value: "edit", ...swipeActionOptions.edit },
];

export const getUpdatedSettingsForSwipeAction = (
  settings: AppSettings,
  swipeAction: SwipeAction,
): AppSettings => {
  return { ...settings, swipeAction };
};
