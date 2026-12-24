import type { SettingsPersistenceInputs } from "./settingsPageStateSnapshot";
import { saveSettings } from "@/features/settings/storage";
import { useEffect, useRef } from "react";
import {
  createUpdatedSettingsSnapshot,
  persistSettingsAfterMount,
} from "./settingsPageCoreActions";
import type { VisibleFeaturesState } from "./featureVisibility";
import { applyTheme } from "./theme";

type UseSettingsPersistenceEffectArgs = SettingsPersistenceInputs & {
  visibleFeatures: VisibleFeaturesState;
  menuOrder: string[];
};

export const useSettingsPersistenceEffect = ({
  form,
  trainDelay,
  visibleFeatures,
  menuOrder,
}: UseSettingsPersistenceEffectArgs) => {
  const didMountRef = useRef(false);

  useEffect(() => {
    persistSettingsAfterMount({
      didMountRef,
      updatedSettings: createUpdatedSettingsSnapshot({
        form,
        trainDelay,
        visibleFeatures,
        menuOrder,
      }),
      saveSettings,
      applyTheme,
    });
  }, [form, trainDelay, visibleFeatures, menuOrder]);
};
