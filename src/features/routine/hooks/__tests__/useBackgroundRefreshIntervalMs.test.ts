import { act, renderHook } from "@testing-library/react";

jest.mock("@/features/settings/storage", () => ({
  DEFAULT_SETTINGS: { backgroundRefreshIntervalMinutes: 30 },
  getSettings: jest.fn(),
  SETTINGS_UPDATED_EVENT: "settings-updated",
}));

import { SETTINGS_NUMBER_RANGES } from "@/features/settings/state/settingsNumberRanges";
import {
  getSettings,
  SETTINGS_UPDATED_EVENT,
} from "@/features/settings/storage";
import { useBackgroundRefreshIntervalMs } from "../useBackgroundRefreshIntervalMs";

const MINUTE_MS = 60 * 1000;
const DEFAULT_MS = 30 * MINUTE_MS;
const { max: MAX_MINUTES } =
  SETTINGS_NUMBER_RANGES.backgroundRefreshIntervalMinutes;

const setStoredMinutes = (backgroundRefreshIntervalMinutes: unknown) => {
  (getSettings as jest.Mock).mockReturnValue({
    backgroundRefreshIntervalMinutes,
  });
};

const dispatchSettingsUpdated = () => {
  act(() => {
    window.dispatchEvent(new CustomEvent(SETTINGS_UPDATED_EVENT));
  });
};

describe("useBackgroundRefreshIntervalMs", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    ["範囲内の値", 15, 15 * MINUTE_MS],
    ["数値の文字列", "15", 15 * MINUTE_MS],
    ["0（自動更新なし）", 0, 0],
    ["上限ちょうど", MAX_MINUTES, MAX_MINUTES * MINUTE_MS],
    ["上限超えは上限にする", MAX_MINUTES + 1, MAX_MINUTES * MINUTE_MS],
    ["負の値は既定値にする", -1, DEFAULT_MS],
    ["数値にできない文字列は既定値にする", "broken", DEFAULT_MS],
    ["無限大は既定値にする", Infinity, DEFAULT_MS],
    ["null は既定値にする", null, DEFAULT_MS],
    ["undefined は既定値にする", undefined, DEFAULT_MS],
  ])("保存された分をミリ秒に変換する: %s", (_label, stored, expected) => {
    setStoredMinutes(stored);

    const { result } = renderHook(() => useBackgroundRefreshIntervalMs());

    expect(result.current).toBe(expected);
  });

  it("設定は、再描画では読み直さず、設定の変更イベントで読み直す", () => {
    setStoredMinutes(30);
    const { result, rerender } = renderHook(() =>
      useBackgroundRefreshIntervalMs(),
    );

    setStoredMinutes(15);
    rerender();
    expect(getSettings).toHaveBeenCalledTimes(1);
    expect(result.current).toBe(30 * MINUTE_MS);

    dispatchSettingsUpdated();
    expect(getSettings).toHaveBeenCalledTimes(2);
    expect(result.current).toBe(15 * MINUTE_MS);
  });

  it("変更イベントで読んだ壊れた値も既定値にする", () => {
    setStoredMinutes(15);
    const { result } = renderHook(() => useBackgroundRefreshIntervalMs());

    setStoredMinutes("broken");
    dispatchSettingsUpdated();

    expect(result.current).toBe(DEFAULT_MS);
  });

  it("アンマウント後は変更イベントを受け取らない", () => {
    setStoredMinutes(30);
    const { unmount } = renderHook(() => useBackgroundRefreshIntervalMs());

    unmount();
    dispatchSettingsUpdated();

    expect(getSettings).toHaveBeenCalledTimes(1);
  });
});
