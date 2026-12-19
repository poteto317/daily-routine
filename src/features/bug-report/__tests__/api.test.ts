import { getFirestoreInstance } from "@/lib/firebaseFirestore";
import * as firestore from "firebase/firestore";
import * as functions from "firebase/functions";
import * as firebaseLib from "@/lib/firebase";
import {
  ANONYMOUS_REPORT_NOT_ALLOWED_CODE,
  submitBugReport,
} from "../api";
import { BUG_REPORTS_COLLECTION } from "../constants";
import {
  restoreImagesEnabledEnv,
  setImagesEnabledEnv,
} from "./imagesEnabledEnv.testUtils";

jest.mock("firebase/firestore", () => ({
  collection: jest.fn(),
  doc: jest.fn(),
  setDoc: jest.fn(),
  serverTimestamp: jest.fn(() => "server-timestamp"),
}));

jest.mock("firebase/functions", () => ({
  getFunctions: jest.fn(),
  httpsCallable: jest.fn(),
}));

const mockCallable = jest.fn();

jest.mock("@/lib/firebaseFirestore", () => ({
  getFirestoreInstance: jest.fn(),
}));

jest.mock("@/lib/firebase", () => ({
  getAuthInstance: jest.fn(),
  isAppCheckReady: jest.fn(() => true),
}));

afterEach(() => {
  restoreImagesEnabledEnv();
});

describe("submitBugReport", () => {
  const docRef = { id: "report-123" };

  beforeEach(() => {
    jest.clearAllMocks();
    (getFirestoreInstance as jest.Mock).mockReturnValue(
      "firestore-instance",
    );
    (firebaseLib.getAuthInstance as jest.Mock).mockReturnValue({
      app: "firebase-app",
      currentUser: { uid: "user-1", isAnonymous: false },
    });
    (firebaseLib.isAppCheckReady as jest.Mock).mockReturnValue(true);
    (functions.getFunctions as jest.Mock).mockReturnValue("functions-instance");
    (functions.httpsCallable as jest.Mock).mockReturnValue(mockCallable);
    mockCallable.mockResolvedValue({ data: { reportId: "server-report" } });
    (firestore.collection as jest.Mock).mockReturnValue("collection-ref");
    (firestore.doc as jest.Mock).mockReturnValue(docRef);
    (firestore.setDoc as jest.Mock).mockResolvedValue(undefined);
  });

  it("bugReports コレクションへ採番した docRef に対して setDoc で uid・status:pending を付与して保存する", async () => {
    const id = await submitBugReport({
      title: "タイトル",
      description: "不具合の内容",
      stepsToReproduce: "手順",
    });

    expect(firestore.collection).toHaveBeenCalledWith(
      "firestore-instance",
      BUG_REPORTS_COLLECTION,
    );
    expect(firestore.doc).toHaveBeenCalledWith("collection-ref");
    expect(firestore.setDoc).toHaveBeenCalledTimes(1);
    expect((firestore.setDoc as jest.Mock).mock.calls[0][0]).toBe(docRef);

    const payload = (firestore.setDoc as jest.Mock).mock.calls[0][1];
    expect(payload.uid).toBe("user-1");
    expect(payload.status).toBe("pending");
    expect(payload.title).toBe("タイトル");
    expect(payload.description).toBe("不具合の内容");
    expect(payload.stepsToReproduce).toBe("手順");
    expect(payload.meta).toBeDefined();
    expect(payload.createdAt).toBe("server-timestamp");
    expect(payload.updatedAt).toBe("server-timestamp");
    expect(payload).not.toHaveProperty("images");

    expect(id).toBe("report-123");
  });

  it("入力値の前後の空白をトリムし、未指定フィールドは空文字にする", async () => {
    await submitBugReport({ description: "  本文  " });

    const payload = (firestore.setDoc as jest.Mock).mock.calls[0][1];
    expect(payload.title).toBe("");
    expect(payload.stepsToReproduce).toBe("");
    expect(payload.description).toBe("本文");
  });

  it("サーバ専用フィールドは書き込まない", async () => {
    await submitBugReport({ description: "本文" });

    const payload = (firestore.setDoc as jest.Mock).mock.calls[0][1];
    expect(payload).not.toHaveProperty("issueNumber");
    expect(payload).not.toHaveProperty("issueUrl");
    expect(payload).not.toHaveProperty("aiLabels");
    expect(payload).not.toHaveProperty("errorMessage");
  });

  it("未ログインなら setDoc も callable も呼ばずに reject する", async () => {
    (firebaseLib.getAuthInstance as jest.Mock).mockReturnValue({
      app: "firebase-app",
      currentUser: null,
    });
    await expect(submitBugReport({ description: "本文" })).rejects.toMatchObject(
      { code: ANONYMOUS_REPORT_NOT_ALLOWED_CODE },
    );
    expect(firestore.setDoc).not.toHaveBeenCalled();
    expect(functions.httpsCallable).not.toHaveBeenCalled();
  });

  it("匿名ユーザーなら setDoc も callable も呼ばずに reject する", async () => {
    (firebaseLib.getAuthInstance as jest.Mock).mockReturnValue({
      app: "firebase-app",
      currentUser: { uid: "anon-1", isAnonymous: true },
    });
    await expect(submitBugReport({ description: "本文" })).rejects.toMatchObject(
      { code: ANONYMOUS_REPORT_NOT_ALLOWED_CODE },
    );
    expect(firestore.setDoc).not.toHaveBeenCalled();
    expect(functions.httpsCallable).not.toHaveBeenCalled();
  });

  it("別の匿名 UID に作り直しても、どちらも setDoc せずに reject する", async () => {
    for (const uid of ["anon-a", "anon-b"]) {
      jest.clearAllMocks();
      (firebaseLib.getAuthInstance as jest.Mock).mockReturnValue({
        app: "firebase-app",
        currentUser: { uid, isAnonymous: true },
      });
      await expect(
        submitBugReport({ description: "本文" }),
      ).rejects.toMatchObject({ code: ANONYMOUS_REPORT_NOT_ALLOWED_CODE });
      expect(firestore.setDoc).not.toHaveBeenCalled();
    }
  });

  it("App Check が未準備ならテキスト報告を書き込まず reject する", async () => {
    (firebaseLib.isAppCheckReady as jest.Mock).mockReturnValue(false);
    const planted = "debug-token-should-not-leak";
    (
      globalThis as typeof globalThis & {
        FIREBASE_APPCHECK_DEBUG_TOKEN?: string;
      }
    ).FIREBASE_APPCHECK_DEBUG_TOKEN = planted;

    try {
      await expect(
        submitBugReport({ description: "本文" }),
      ).rejects.toMatchObject({
        code: "app-check/unavailable",
      });
      expect(firestore.setDoc).not.toHaveBeenCalled();
      expect(functions.httpsCallable).not.toHaveBeenCalled();

      try {
        await submitBugReport({ description: "本文" });
        throw new Error("should have rejected");
      } catch (error) {
        expect(String(error)).not.toContain(planted);
        expect((error as Error).message).not.toContain(planted);
        expect((error as { code?: string }).code).not.toContain(planted);
      }
    } finally {
      delete (
        globalThis as typeof globalThis & {
          FIREBASE_APPCHECK_DEBUG_TOKEN?: string;
        }
      ).FIREBASE_APPCHECK_DEBUG_TOKEN;
    }
  });

  it("setDoc が失敗した場合、エラーが伝播する", async () => {
    (firestore.setDoc as jest.Mock).mockRejectedValue(
      new Error("firestore write failed"),
    );
    await expect(submitBugReport({ description: "本文" })).rejects.toThrow(
      "firestore write failed",
    );
  });

  describe("画像添付が有効なとき", () => {
    beforeEach(() => {
      setImagesEnabledEnv("true");
    });

    it("画像をサーバーに送り、サーバーで確定した報告 ID を返す", async () => {
      const file = new File([new Uint8Array([137, 80, 78, 71])], "shot.png", {
        type: "image/png",
      });

      await expect(
        submitBugReport({ description: "  画像つき報告  " }, [file]),
      ).resolves.toBe("server-report");

      expect(functions.getFunctions).toHaveBeenCalledWith(
        "firebase-app",
        "asia-northeast1",
      );
      expect(functions.httpsCallable).toHaveBeenCalledWith(
        "functions-instance",
        "submitBugReportWithImages",
        { timeout: 180_000 },
      );
      expect(mockCallable).toHaveBeenCalledWith({
        description: "画像つき報告",
        title: "",
        stepsToReproduce: "",
        meta: expect.any(Object),
        images: [{ contentType: "image/png", base64: "iVBORw==" }],
      });
      expect(firestore.setDoc).not.toHaveBeenCalled();
    });

    it("App Check が未準備なら画像報告を callable せず reject する", async () => {
      (firebaseLib.isAppCheckReady as jest.Mock).mockReturnValue(false);
      const file = new File([new Uint8Array([137, 80, 78, 71])], "shot.png", {
        type: "image/png",
      });

      await expect(
        submitBugReport({ description: "画像つき報告" }, [file]),
      ).rejects.toMatchObject({ code: "app-check/unavailable" });
      expect(functions.httpsCallable).not.toHaveBeenCalled();
      expect(firestore.setDoc).not.toHaveBeenCalled();
    });

    it("枠が不足した場合はエラーを伝播し、本文だけでは送信しない", async () => {
      const file = new File(["image"], "shot.png", { type: "image/png" });
      const error = { code: "functions/resource-exhausted" };
      mockCallable.mockRejectedValueOnce(error);

      await expect(
        submitBugReport({ description: "本文" }, [file]),
      ).rejects.toBe(error);
      expect(firestore.setDoc).not.toHaveBeenCalled();
    });
  });

  describe("画像添付が無効なとき", () => {
    beforeEach(() => {
      setImagesEnabledEnv(undefined);
    });

    it("画像があれば、認証確認・callable・Firestore への書き込みをせずに例外を投げる", async () => {
      const image = new File([new Uint8Array(8)], "a.png", {
        type: "image/png",
      });
      await expect(
        submitBugReport({ description: "内容", stepsToReproduce: "" }, [image]),
      ).rejects.toThrow("bug report images are disabled");
      expect(firebaseLib.getAuthInstance).not.toHaveBeenCalled();
      expect(functions.httpsCallable).not.toHaveBeenCalled();
      expect(firestore.setDoc).not.toHaveBeenCalled();
    });

    it("画像が空の配列なら、callable を使わずに Firestore に保存する", async () => {
      await submitBugReport({ description: "内容", stepsToReproduce: "" }, []);
      expect(firestore.setDoc).toHaveBeenCalledTimes(1);
      expect(functions.httpsCallable).not.toHaveBeenCalled();
    });
  });
});
