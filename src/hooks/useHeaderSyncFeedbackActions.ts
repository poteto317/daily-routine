import { useCallback } from "react";
import { applyHeaderSyncFeedback } from "./headerSyncFeedback";
import { createHeaderSyncFeedbackActionsResult } from "./headerSyncFeedbackActionsResult";
import { HEADER_SYNC_CONFIRM_MESSAGES } from "./headerSyncMessages";
import type { HeaderSyncResult } from "./useHeaderSync";

type UseHeaderSyncFeedbackActionsArgs = {
  handleUpload: () => Promise<HeaderSyncResult>;
  handleDownload: () => Promise<HeaderSyncResult>;
  confirmAction?: (message: string) => boolean;
};

export const useHeaderSyncFeedbackActions = ({
  handleUpload,
  handleDownload,
  confirmAction = confirm,
}: UseHeaderSyncFeedbackActionsArgs) => {
  const handleUploadClick = useCallback(async () => {
    if (!confirmAction(HEADER_SYNC_CONFIRM_MESSAGES.upload)) return;
    const result = await handleUpload();
    applyHeaderSyncFeedback({ result });
  }, [handleUpload, confirmAction]);

  const handleDownloadClick = useCallback(async () => {
    if (!confirmAction(HEADER_SYNC_CONFIRM_MESSAGES.download)) return;
    const result = await handleDownload();
    applyHeaderSyncFeedback({ result });
  }, [handleDownload, confirmAction]);

  return createHeaderSyncFeedbackActionsResult({
    handleUploadClick,
    handleDownloadClick,
  });
};
