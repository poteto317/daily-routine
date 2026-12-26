import { PRESET_MANAGER_MESSAGES } from "../presetManagerPresentation";

describe("PRESET_MANAGER_MESSAGES", () => {
  it("置換の特殊な文字を含むプリセット名も、適用後の通知にそのまま入る", () => {
    expect(PRESET_MANAGER_MESSAGES.alertPresetApplied("A$&B$'C")).toBe(
      "A$&B$'C を選択した曜日に適用しました",
    );
  });
});
