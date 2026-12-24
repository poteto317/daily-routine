import { pickFields } from "@/lib/pickFields";
import type { Dispatch, SetStateAction } from "react";
import type { TransferOptions, TransferStatus } from "./constants";

type ExportTransferStateResultArgs = {
  exportStatus: TransferStatus;
  exportOptions: TransferOptions;
  setExportOptions: Dispatch<SetStateAction<TransferOptions>>;
  handleExport: () => void;
};

export const createExportTransferStateResult = (
  args: ExportTransferStateResultArgs,
) =>
  pickFields(
    args,
    "exportStatus",
    "exportOptions",
    "setExportOptions",
    "handleExport",
  );
