import { useTransferControls } from "./useTransferControls";
import { createExportTransferStateResult } from "./exportTransferStateResult";
import { useExportTransferAction } from "./useExportTransferAction";

export const useExportTransferState = () => {
  const {
    status: exportStatus,
    setStatus: setExportStatus,
    options: exportOptions,
    setOptions: setExportOptions,
  } = useTransferControls();
  const handleExport = useExportTransferAction({
    exportOptions,
    setExportStatus,
  });

  return createExportTransferStateResult({
    exportStatus,
    exportOptions,
    setExportOptions,
    handleExport,
  });
};
