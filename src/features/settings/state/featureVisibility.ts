import { getSettings } from "@/features/settings/storage";
import { resolveVisibleFeatures } from "./resolveVisibleFeatures";

export type { VisibleFeaturesState } from "./resolveVisibleFeatures";

export const getInitialVisibleFeatures = () =>
  resolveVisibleFeatures(getSettings().visibleFeatures);
