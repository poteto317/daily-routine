import presetTexts from "./locales/ja.json";

export const PRESET_MANAGER_TEXT = {
  title: presetTexts.manager.title,
  description: presetTexts.manager.description,
} as const;

export const PRESET_MANAGER_MESSAGES = {
  alertMissingFields: presetTexts.manager.messages.alertMissingFields,
  confirmDeletePreset: presetTexts.manager.messages.confirmDeletePreset,
  alertNoSelectionForApply:
    presetTexts.manager.messages.alertNoSelectionForApply,
  alertEmptyPreset: presetTexts.manager.messages.alertEmptyPreset,
  confirmApplyPreset: ({
    presetName,
    dayLabels,
    routineCount,
  }: {
    presetName: string;
    dayLabels: string[];
    routineCount: number;
  }) =>
    presetTexts.manager.messages.confirmApplyPresetTemplate
      .replace("{days}", dayLabels.join("・"))
      .replace("{count}", String(routineCount))
      // プリセット名は利用者の入力なので最後に入れる（名前中の {days} などを展開しない）
      .replace("{presetName}", () => presetName),
  alertPresetApplied: (presetName: string) =>
    presetTexts.manager.messages.alertPresetAppliedTemplate.replace(
      "{presetName}",
      () => presetName,
    ),
} as const;
