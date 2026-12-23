import { getAppBuildId } from "@/lib/appBuildId";

// ビルドごとに決まる値なので、ビルド時に作った応答を返す
export const dynamic = "force-static";

/** 公開中の版を返す。開いたままの画面が、新しい版が出たかを調べるために使う。 */
export const GET = (): Response => Response.json({ version: getAppBuildId() });
