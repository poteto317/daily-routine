import { applyThemeToDocument } from "../documentTheme";

const appliedClasses = () => [...document.documentElement.classList];

describe("applyThemeToDocument", () => {
  afterEach(() => {
    document.documentElement.className = "";
  });

  it.each(["light", "dark"] as const)(
    "%s は、前のテーマのクラスを外して自分のクラスだけを付け、OS の設定を見ない",
    (theme) => {
      document.documentElement.classList.add("light", "dark");
      const prefersDark = jest.fn(() => true);

      applyThemeToDocument(theme, prefersDark);

      expect(appliedClasses()).toEqual([theme]);
      expect(prefersDark).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["auto", true, ["dark"]],
    ["auto", false, []],
    ["unknown", true, ["dark"]],
    ["unknown", false, []],
  ])(
    "%s は OS の設定に従う（OS がダーク: %s）",
    (theme, prefersDark, expected) => {
      document.documentElement.classList.add("light", "dark");

      applyThemeToDocument(theme as "auto", () => prefersDark);

      expect(appliedClasses()).toEqual(expected);
    },
  );

  it("テーマ以外のクラスは残す", () => {
    document.documentElement.classList.add("font-loaded", "dark");

    applyThemeToDocument("light", () => true);

    expect(appliedClasses()).toEqual(["font-loaded", "light"]);
  });
});
