import { act } from "@testing-library/react";
import {
  STORAGE_WRITE_FAILED_EVENT,
  type StorageWriteFailureDetail,
} from "../core";

export const emitFailure = (detail: StorageWriteFailureDetail) => {
  act(() => {
    window.dispatchEvent(
      new CustomEvent<StorageWriteFailureDetail>(STORAGE_WRITE_FAILED_EVENT, {
        detail,
      }),
    );
  });
};
