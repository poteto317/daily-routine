import { VERSION_CHECK_INTERVAL_MS } from "./constants";

/**
 * 今すぐ、画面が再び表示されたとき、表示中は 1 時間ごとに check を呼ぶ。
 * 前の check が終わるまでは、次を始めない。
 *
 * @returns 止める関数
 */
export const startVersionCheckSchedule = (
  check: () => Promise<void>,
): (() => void) => {
  let isChecking = false;

  const run = async () => {
    if (isChecking || document.visibilityState !== "visible") return;
    isChecking = true;
    try {
      await check();
    } finally {
      isChecking = false;
    }
  };
  const handleTrigger = () => void run();

  handleTrigger();
  document.addEventListener("visibilitychange", handleTrigger);
  const intervalId = setInterval(handleTrigger, VERSION_CHECK_INTERVAL_MS);

  return () => {
    document.removeEventListener("visibilitychange", handleTrigger);
    clearInterval(intervalId);
  };
};
