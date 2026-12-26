import { applyThemeToDocument } from "@/lib/documentTheme";

export const applyTheme = (theme: "light" | "dark" | "auto") => {
  applyThemeToDocument(
    theme,
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
  );
};
