import type { SettingsPersistenceInputs } from "./settingsPageStateSnapshot";
import { useSettingsPersistenceEffect } from "./useSettingsPersistenceEffect";
import { useSettingsPersistenceState } from "./useSettingsPersistenceState";

export const useSettingsPersistence = ({
  form,
  trainDelay,
}: SettingsPersistenceInputs) => {
  const persistenceState = useSettingsPersistenceState();

  useSettingsPersistenceEffect({
    form,
    trainDelay,
    visibleFeatures: persistenceState.visibleFeatures,
    menuOrder: persistenceState.menuOrder,
  });

  return persistenceState;
};
