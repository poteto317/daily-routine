import { useTransferControls } from "./useTransferControls";
import { createImportTransferStateResult } from "./importTransferStateResult";
import { useImportTransferAction } from "./useImportTransferAction";
import { useImportTransferFileInput } from "./useImportTransferFileInput";

export const useImportTransferState = () => {
  const {
    status: importStatus,
    setStatus: setImportStatus,
    options: importOptions,
    setOptions: setImportOptions,
  } = useTransferControls();
  const { fileInputRef, handleImportClick } = useImportTransferFileInput();
  const handleImport = useImportTransferAction({
    importOptions,
    setImportStatus,
  });

  return createImportTransferStateResult({
    importStatus,
    importOptions,
    setImportOptions,
    fileInputRef,
    handleImportClick,
    handleImport,
  });
};
