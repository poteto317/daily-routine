import * as logger from "firebase-functions/logger";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import type { Firestore } from "../adminSdk";
import { anthropicApiKey } from "../claude/anthropicApiKey";
import { isAnonymousSignInProvider } from "../bugReport/isAnonymousBugReportOwner";
import { isClaudeDisabledKey } from "../claude/isClaudeDisabledKey";
import { consumePhotoQuota } from "../claude/consumePhotoQuota";
import { IdentifyError } from "./identifyError";
import { validateIdentifyRequest } from "./validateIdentifyRequest";

/** callable の要求のうち、判定に使う部分 */
type IdentifyCall = {
  auth?: {
    uid: string;
    token?: { firebase?: { sign_in_provider?: string } };
  };
  data: unknown;
};

type IdentifyDeps = {
  apiKey: string;
  consumeQuota: (uid: string) => Promise<void>;
  logger: { warn(message: string): void };
};

/**
 * 写真の判定 1 回分。認証・入力・設定の順に確かめ、回数を消費してから Claude を呼ぶ。
 * 失敗を繰り返して呼び続けられないように、消費した回数は Claude が失敗しても戻さない。
 * ログには失敗の分類だけを出し、画像・種目名・キーは出さない。
 */
export const handleIdentify = async (
  { auth, data }: IdentifyCall,
  deps: IdentifyDeps,
): Promise<{ exerciseIds: string[] }> => {
  if (!auth) throw new HttpsError("unauthenticated", "Sign-in required");
  if (isAnonymousSignInProvider(auth.token?.firebase?.sign_in_provider)) {
    throw new HttpsError("permission-denied", "Anonymous use is not allowed");
  }
  const request = validateIdentifyRequest(data);
  // Secret の末尾の改行などでヘッダーの組み立てが失敗しないよう、trim した値を使う
  const apiKey = deps.apiKey.trim();
  if (isClaudeDisabledKey(apiKey)) {
    throw new HttpsError("failed-precondition", "Identification is disabled");
  }
  await deps.consumeQuota(auth.uid);

  try {
    // 他の関数のコールドスタート時に Claude SDK を読み込まない
    const { createClaudeIdentifySender, identifyWithClaude } =
      await import("./identifyWithClaude.js");
    const exerciseIds = await identifyWithClaude(
      request,
      createClaudeIdentifySender(apiKey),
    );
    return { exerciseIds };
  } catch (error) {
    const reason = error instanceof IdentifyError ? error.reason : "unknown";
    deps.logger.warn(`写真の判定に失敗しました (${reason})`);
    throw new HttpsError("internal", "Identification failed");
  }
};

export const identifyWorkoutExercise = (db: Firestore) =>
  onCall(
    {
      region: "asia-northeast1",
      enforceAppCheck: true,
      // Claude 最大 45 秒と Firestore の読み書きが収まる長さ
      timeoutSeconds: 60,
      memory: "512MiB",
      secrets: [anthropicApiKey],
    },
    (request) =>
      handleIdentify(request, {
        apiKey: anthropicApiKey.value(),
        consumeQuota: (uid) =>
          consumePhotoQuota(db, "workoutPhotoUsage", uid, Date.now()),
        logger,
      }),
  );
