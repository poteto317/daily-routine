import { collection, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { getAuthInstance, isAppCheckReady } from "@/lib/firebase";
import { getFirestoreInstance } from "@/lib/firebaseFirestore";
import { BUG_REPORTS_COLLECTION, isBugReportImagesEnabled } from "./constants";
import { collectBugReportMeta } from "./collectBugReportMeta";
import { buildBugReportPayload } from "./helpers";
import { encodeBugReportImages } from "./imageUpload";
import type { BugReportInput, BugReportMeta } from "./types";

type ImageReportRequest = BugReportInput & {
  meta: BugReportMeta;
  images: Awaited<ReturnType<typeof encodeBugReportImages>>;
};

/** 匿名または未ログインで報告できないときのエラーコード（文言は UI 側で対応） */
export const ANONYMOUS_REPORT_NOT_ALLOWED_CODE = "auth/anonymous-not-allowed";

/** App Check が未準備で報告を書けないときのエラーコード（文言は UI 側で対応） */
export const APP_CHECK_UNAVAILABLE_CODE = "app-check/unavailable";

const rejectAnonymousOrSignedOut = (): never => {
  const error = new Error(ANONYMOUS_REPORT_NOT_ALLOWED_CODE);
  (error as Error & { code: string }).code = ANONYMOUS_REPORT_NOT_ALLOWED_CODE;
  throw error;
};

/**
 * 不具合報告を送信し、作成されたドキュメント ID を返す。
 * 未ログイン・匿名ユーザーは書き込まずに reject する。
 * 画像添付が無効（isBugReportImagesEnabled() が偽）なのに画像が渡されたら、何も送らずに例外を投げる。
 */
export const submitBugReport = async (
  input: BugReportInput,
  images?: readonly File[],
): Promise<string> => {
  if (images?.length && !isBugReportImagesEnabled()) {
    throw new Error("bug report images are disabled");
  }

  const user = getAuthInstance().currentUser;
  if (!user || user.isAnonymous) {
    return rejectAnonymousOrSignedOut();
  }

  if (!isAppCheckReady()) {
    const error = new Error(APP_CHECK_UNAVAILABLE_CODE);
    (error as Error & { code: string }).code = APP_CHECK_UNAVAILABLE_CODE;
    throw error;
  }

  const payload = buildBugReportPayload(
    input,
    user.uid,
    collectBugReportMeta(),
  );

  if (images?.length) {
    const encoded = await encodeBugReportImages(images);
    const functions = getFunctions(getAuthInstance().app, "asia-northeast1");
    const submitWithImages = httpsCallable<
      ImageReportRequest,
      { reportId: string }
    >(functions, "submitBugReportWithImages", { timeout: 180_000 });
    const { title, description, stepsToReproduce, meta } = payload;
    const { data } = await submitWithImages({
      title,
      description,
      stepsToReproduce,
      meta,
      images: encoded,
    });
    return data.reportId;
  }

  const firestore = getFirestoreInstance();
  const docRef = doc(collection(firestore, BUG_REPORTS_COLLECTION));
  await setDoc(docRef, {
    ...payload,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return docRef.id;
};
