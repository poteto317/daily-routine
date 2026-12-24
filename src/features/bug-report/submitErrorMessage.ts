import {
  ANONYMOUS_REPORT_NOT_ALLOWED_CODE,
  APP_CHECK_UNAVAILABLE_CODE,
} from "./api";
import { isReportUnconfirmed } from "./isReportUnconfirmed";
import texts from "./locales/ja.json";

export const getSubmitErrorMessage = (error: unknown): string => {
  const code = (error as { code?: unknown } | null)?.code;
  switch (code) {
    case "functions/resource-exhausted":
      return texts.status.imageQuotaExceeded;
    case ANONYMOUS_REPORT_NOT_ALLOWED_CODE:
      return texts.status.anonymousNotAllowed;
    case APP_CHECK_UNAVAILABLE_CODE:
      return texts.status.appCheckUnavailable;
    default:
      return isReportUnconfirmed(error)
        ? texts.status.submitUnconfirmed
        : texts.status.submitError;
  }
};
