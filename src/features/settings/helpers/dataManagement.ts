import texts from "../locales/ja.json";
import { type TransferOptions, type TransferStatus } from "../state/constants";
import { TRANSFER_GROUPS } from "../state/dataTransferGroups";

type ButtonViewState = {
  disabled: boolean;
  className: string;
  label: string;
};

type DataOptionItem = {
  key: keyof TransferOptions;
  label: string;
};

const hasSelectedOption = (options: TransferOptions): boolean => {
  return Object.values(options).some((value) => value);
};

export const getExportButtonViewState = (
  exportStatus: TransferStatus,
  importStatus: TransferStatus,
  options: TransferOptions,
): ButtonViewState => {
  const hasSelection = hasSelectedOption(options);
  const disabled = importStatus === "success" || !hasSelection;

  if (disabled) {
    return {
      disabled,
      className: "bg-gray-400 text-white cursor-not-allowed",
      label: texts.dataManagement.exportLabels.idle,
    };
  }

  if (exportStatus === "success") {
    return {
      disabled,
      className: "bg-green-600 text-white",
      label: texts.dataManagement.exportLabels.success,
    };
  }

  if (exportStatus === "error") {
    return {
      disabled,
      className: "bg-red-600 text-white",
      label: texts.dataManagement.exportLabels.error,
    };
  }

  return {
    disabled,
    className: "bg-indigo-600 text-white hover:bg-indigo-700",
    label: texts.dataManagement.exportLabels.idle,
  };
};

export const getImportButtonViewState = (
  importStatus: TransferStatus,
  options: TransferOptions,
): ButtonViewState => {
  const hasSelection = hasSelectedOption(options);
  const disabled = importStatus === "success" || !hasSelection;

  if (importStatus === "success") {
    return {
      disabled,
      className: "bg-green-600 text-white cursor-wait",
      label: texts.dataManagement.importLabels.success,
    };
  }

  if (importStatus === "error") {
    return {
      disabled,
      className: "bg-red-600 text-white",
      label: texts.dataManagement.importLabels.error,
    };
  }

  if (!hasSelection) {
    return {
      disabled,
      className: "bg-gray-400 text-white cursor-not-allowed",
      label: texts.dataManagement.importLabels.idle,
    };
  }

  return {
    disabled,
    className: "bg-purple-600 text-white hover:bg-purple-700",
    label: texts.dataManagement.importLabels.idle,
  };
};

export const DATA_MANAGEMENT_MESSAGES = {
  alertNoSelection: texts.dataManagement.messages.alertNoSelection,
  confirmImport: (types: string[]) =>
    texts.dataManagement.messages.confirmImportTemplate.replace("{types}", () =>
      types.join(", "),
    ),
} as const;

/**
 * チェックボックスに並べる項目。
 *
 * グループ定義表から導く。表にだけ足してチェックボックスに出し忘れる、
 * という取りこぼしを防ぐため。
 */
export const DATA_OPTION_ITEMS: DataOptionItem[] = TRANSFER_GROUPS.map(
  (group) => ({ key: group.key, label: group.label }),
);

export const getUpdatedTransferOptions = (
  options: TransferOptions,
  key: keyof TransferOptions,
  checked: boolean,
): TransferOptions => {
  return { ...options, [key]: checked };
};
