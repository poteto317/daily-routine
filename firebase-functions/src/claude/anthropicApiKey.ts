import { defineSecret } from "firebase-functions/params";

/** Claude の呼び出しに使う（起票内容の整形、写真からの種目判定）。使わない場合は none を登録する */
export const anthropicApiKey = defineSecret("ANTHROPIC_API_KEY");
