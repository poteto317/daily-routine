import { applyThemeToDocument } from "@/lib/documentTheme";
import { getSettings } from "@/lib/storage";

export const getSafeTheme = (): "light" | "dark" | "auto" => {
  try {
    return getSettings().theme;
  } catch {
    return "auto";
  }
};

export const applyStoredTheme = (mediaQuery: MediaQueryList) => {
  applyThemeToDocument(getSafeTheme(), () => mediaQuery.matches);
};
