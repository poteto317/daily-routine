import { withTimeout } from "@/lib/withTimeout";
import { APP_UPDATE_TIMEOUT_MS } from "./constants";

/** 公開中の版を取得する。通信の失敗や想定外の応答は、分からないものとして null を返す。 */
export const fetchLatestVersion = async (): Promise<string | null> => {
  try {
    return await withTimeout(
      async (signal) => {
        const response = await fetch("/api/version", {
          cache: "no-store",
          signal,
        });
        if (!response.ok) return null;
        const body = (await response.json()) as { version?: unknown } | null;
        const version = body?.version;
        return typeof version === "string" && version.trim() !== ""
          ? version
          : null;
      },
      APP_UPDATE_TIMEOUT_MS,
      "Version check timed out",
    );
  } catch {
    return null;
  }
};
