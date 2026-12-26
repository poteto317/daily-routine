import * as logger from "firebase-functions/logger";
import { defineSecret } from "firebase-functions/params";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { z } from "zod";
import type { Firestore } from "../adminSdk";
import { isAnonymousSignInProvider } from "../bugReport/isAnonymousBugReportOwner";
import { consumePhotoQuota } from "../claude/consumePhotoQuota";
import { isClaudeDisabledKey } from "../claude/isClaudeDisabledKey";
import { jpegPhoto } from "../claude/photoSchema";

const receiptKey = defineSecret("BUDGET_RECEIPT_API_KEY");
const input = z.strictObject({
  image: jpegPhoto,
  categories: z.array(z.string().max(100).trim().min(1)).max(100),
});

export const scanBudgetReceipt = (db: Firestore) =>
  onCall(
    {
      region: "asia-northeast1",
      enforceAppCheck: true,
      timeoutSeconds: 60,
      memory: "512MiB",
      secrets: [receiptKey],
    },
    async ({ auth, data }) => {
      if (!auth) throw new HttpsError("unauthenticated", "Sign-in required");
      const provider = auth.token?.firebase?.sign_in_provider;
      if (!provider || isAnonymousSignInProvider(provider)) {
        throw new HttpsError("permission-denied", "Sign-in required");
      }
      const parsed = input.safeParse(data);
      if (!parsed.success)
        throw new HttpsError("invalid-argument", "Invalid receipt input");
      const apiKey = receiptKey.value().trim();
      if (isClaudeDisabledKey(apiKey))
        throw new HttpsError("failed-precondition", "Receipt scan unavailable");
      await consumePhotoQuota(db, "budgetReceiptUsage", auth.uid, Date.now());

      try {
        // SDK はこの関数の有効な要求時にだけ読み込む。
        const { readReceipt, createReceiptSender } =
          await import("./readReceipt.js");
        return await readReceipt(parsed.data, createReceiptSender(apiKey));
      } catch {
        logger.warn("レシートの読み取りに失敗しました");
        throw new HttpsError("internal", "Receipt scan failed");
      }
    },
  );
