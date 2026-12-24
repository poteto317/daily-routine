export const getSettingsToggleClassName = (enabled: boolean): string => {
  return `relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
    enabled ? "bg-blue-600" : "bg-gray-300 dark:bg-gray-600"
  }`;
};

export const getSettingsThumbClassName = (enabled: boolean): string => {
  return `inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
    enabled ? "translate-x-6" : "translate-x-1"
  }`;
};
