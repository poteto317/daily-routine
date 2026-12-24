import { fireEvent, render, screen } from "@testing-library/react";
import { AppearanceSection } from "../components/AppearanceSection";
import { DEFAULT_SETTINGS } from "../storage";

it("テーマとスワイプ操作の選択をそれぞれの更新先だけに渡す", () => {
  const settings = {
    ...DEFAULT_SETTINGS,
    theme: "light" as const,
    swipeAction: "delete" as const,
  };
  const setSettings = jest.fn();
  const handleThemeChange = jest.fn();
  render(
    <AppearanceSection
      settings={settings}
      setSettings={setSettings}
      handleThemeChange={handleThemeChange}
    />,
  );
  fireEvent.click(screen.getByRole("radio", { name: /ダークモード/ }));
  expect(handleThemeChange).toHaveBeenCalledWith("dark");
  expect(setSettings).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("radio", { name: /編集画面/ }));
  expect(setSettings).toHaveBeenCalledWith({
    ...settings,
    swipeAction: "edit",
  });
  expect(handleThemeChange).toHaveBeenCalledTimes(1);
});
