type Theme = "light" | "dark" | "auto";

/**
 * テーマのクラスを html 要素に付け直す。
 *
 * light も明示して付ける。globals.css は、OS がダークで light クラスが無いときに
 * 背景を暗くするため、dark を外すだけでは暗いまま残る。
 *
 * prefersDark は OS の設定に従うとき（auto）だけ呼ぶ。
 */
export const applyThemeToDocument = (
  theme: Theme,
  prefersDark: () => boolean,
): void => {
  const { classList } = document.documentElement;
  classList.remove("light", "dark");

  if (theme === "light" || theme === "dark") {
    classList.add(theme);
    return;
  }

  if (prefersDark()) classList.add("dark");
};
