import configJa from "./locales/ja.json";
import days from "./locales/days.ja.json";

export const { appConfig, menuConfig } = configJa;
export const uiTextConfig = { ...configJa.uiTextConfig, days };

export interface MenuItem {
  id: string;
  label: string;
  icon: string;
  route: string;
  badge?: {
    text: string;
    color: string;
  };
}
