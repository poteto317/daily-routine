import { VISIBLE_FEATURE_ITEMS } from "../state/constants";
import { type VisibleFeaturesState } from "../state/featureVisibility";

export const FEATURE_VISIBILITY_ITEMS = VISIBLE_FEATURE_ITEMS;

export const getUpdatedVisibleFeatures = (
  visibleFeatures: VisibleFeaturesState,
  key: keyof VisibleFeaturesState,
): VisibleFeaturesState => {
  return {
    ...visibleFeatures,
    [key]: !visibleFeatures[key],
  };
};

export {
  getSettingsToggleClassName as getFeatureToggleClassName,
  getSettingsThumbClassName as getFeatureThumbClassName,
} from "./toggleStyles";
