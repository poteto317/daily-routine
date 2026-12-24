import { useState } from "react";
import {
  ALL_TRANSFER_OPTIONS,
  type TransferOptions,
  type TransferStatus,
} from "./constants";

export const useTransferControls = () => {
  const [status, setStatus] = useState<TransferStatus>("idle");
  const [options, setOptions] = useState<TransferOptions>(ALL_TRANSFER_OPTIONS);
  return { status, setStatus, options, setOptions };
};
