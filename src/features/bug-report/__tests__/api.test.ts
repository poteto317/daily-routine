import { getFirestoreInstance } from "@/lib/firebaseFirestore";
import * as firestore from "firebase/firestore";
import * as functions from "firebase/functions";
import * as firebaseLib from "@/lib/firebase";
import { ANONYMOUS_REPORT_NOT_ALLOWED_CODE, submitBugReport } from "../api";
import { isReportUnconfirmed } from "../isReportUnconfirmed";
import { BUG_REPORTS_COLLECTION } from "../constants";
import {
  restoreImagesEnabledEnv,
  setImagesEnabledEnv,
} from "./imagesEnabledEnv.testUtils";

const mockSet = jest.fn();
const mockCommit = jest.fn();
const mockGetDocFromServer = jest.fn();

jest.mock("firebase/firestore", () => ({
  collection: jest.fn(),
  doc: jest.fn(),
  getDocFromServer: (ref: unknown) => mockGetDocFromServer(ref),
  runTransaction: async (
    _db: unknown,
    update: (transaction: unknown) => Promise<void>,
  ) => {
    await update({ set: mockSet });
    await mockCommit();
  },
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
    (getFirestoreInstance as jest.Mock).mockReturnValue("firestore-instance");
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
    mockCommit.mockResolvedValue(undefined);
    mockGetDocFromServer.mockRejectedValue({ code: "permission-denied" });
  });

  it("bugReports コレクションへ採番した docRef に対して uid・status:pending を付与して保存する", async () => {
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
    expect(mockSet).toHaveBeenCalledTimes(1);
    expect(mockSet.mock.calls[0][0]).toBe(docRef);

    const payload = mockSet.mock.calls[0][1];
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

    const payload = mockSet.mock.calls[0][1];
    expect(payload.title).toBe("");
    expect(payload.stepsToReproduce).toBe("");
    expect(payload.description).toBe("本文");
  });

  it("サーバ専用フィールドは書き込まない", async () => {
    await submitBugReport({ description: "本文" });

    const payload = mockSet.mock.calls[0][1];
    expect(payload).not.toHaveProperty("issueNumber");
    expect(payload).not.toHaveProperty("issueUrl");
    expect(payload).not.toHaveProperty("aiLabels");
    expect(payload).not.toHaveProperty("errorMessage");
  });

  it("未ログインなら 書き込みも callable も呼ばずに reject する", async () => {
    (firebaseLib.getAuthInstance as jest.Mock).mockReturnValue({
      app: "firebase-app",
      currentUser: null,
    });
    await expect(
      submitBugReport({ description: "本文" }),
    ).rejects.toMatchObject({ code: ANONYMOUS_REPORT_NOT_ALLOWED_CODE });
    expect(mockSet).not.toHaveBeenCalled();
    expect(functions.httpsCallable).not.toHaveBeenCalled();
  });

  it("匿名ユーザーなら 書き込みも callable も呼ばずに reject する", async () => {
    (firebaseLib.getAuthInstance as jest.Mock).mockReturnValue({
      app: "firebase-app",
      currentUser: { uid: "anon-1", isAnonymous: true },
    });
    await expect(
      submitBugReport({ description: "本文" }),
    ).rejects.toMatchObject({ code: ANONYMOUS_REPORT_NOT_ALLOWED_CODE });
    expect(mockSet).not.toHaveBeenCalled();
    expect(functions.httpsCallable).not.toHaveBeenCalled();
  });

  it("別の匿名 UID に作り直しても、どちらも書き込まずに reject する", async () => {
    for (const uid of ["anon-a", "anon-b"]) {
      jest.clearAllMocks();
      (firebaseLib.getAuthInstance as jest.Mock).mockReturnValue({
        app: "firebase-app",
        currentUser: { uid, isAnonymous: true },
      });
      await expect(
        submitBugReport({ description: "本文" }),
      ).rejects.toMatchObject({ code: ANONYMOUS_REPORT_NOT_ALLOWED_CODE });
      expect(mockSet).not.toHaveBeenCalled();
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
      expect(mockSet).not.toHaveBeenCalled();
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

  it("書き込みが失敗した場合、エラーが伝播する", async () => {
    mockCommit.mockRejectedValue(new Error("firestore write failed"));
    await expect(submitBugReport({ description: "本文" })).rejects.toThrow(
      "firestore write failed",
    );
  });

  it("書き込みの応答だけが失われ、文書が届いていれば成功にする", async () => {
    mockCommit.mockRejectedValue({ code: "deadline-exceeded" });
    mockGetDocFromServer.mockResolvedValue({ exists: () => true });

    await expect(submitBugReport({ description: "本文" })).resolves.toBe(
      "report-123",
    );
  });

  describe("送り直し", () => {
    const offline = { code: "unavailable" };
    let count = 0;
    const lastId = () => mockSet.mock.lastCall![0].id;

    beforeEach(async () => {
      // 採番ではそのつど別の ID、指定した ID ではその文書を返す
      (firestore.doc as jest.Mock).mockImplementation(
        (_parent: unknown, _collection?: string, id?: string) => ({
          id: id ?? `new-${++count}`,
        }),
      );
      // ほかのテストが残した ID を使い切る
      await submitBugReport({ description: "準備" });
      mockCommit.mockRejectedValue(offline);
    });

    it("同じ内容なら同じ ID で送り、成功した後は別の ID にする", async () => {
      const input = { description: "本文", stepsToReproduce: "手順" };
      await expect(submitBugReport(input)).rejects.toBe(offline);
      const first = lastId();

      mockCommit.mockResolvedValue(undefined);
      await expect(submitBugReport({ ...input })).resolves.toBe(first);

      await submitBugReport(input);
      expect(lastId()).not.toBe(first);
    });

    it("内容が変わったら別の ID にする", async () => {
      await expect(submitBugReport({ description: "A" })).rejects.toBe(offline);
      const first = lastId();
      await expect(submitBugReport({ description: "B" })).rejects.toBe(offline);

      expect(lastId()).not.toBe(first);
    });

    it("ユーザーが変わったら別の ID にする", async () => {
      await expect(submitBugReport({ description: "A" })).rejects.toBe(offline);
      const first = lastId();
      (firebaseLib.getAuthInstance as jest.Mock).mockReturnValue({
        currentUser: { uid: "user-2", isAnonymous: false },
      });
      await expect(submitBugReport({ description: "A" })).rejects.toBe(offline);

      expect(lastId()).not.toBe(first);
    });

    it("時間切れの後に確認が成功しても、送り直しは同じ ID にする", async () => {
      jest.useFakeTimers();
      try {
        let respond!: (value: unknown) => void;
        mockGetDocFromServer.mockReturnValueOnce(
          new Promise((resolve) => {
            respond = resolve;
          }),
        );
        const settled = submitBugReport({ description: "A" }).catch(
          (error: unknown) => error,
        );
        await jest.advanceTimersByTimeAsync(30_000);
        expect(isReportUnconfirmed(await settled)).toBe(true);
        const first = lastId();
        respond({ exists: () => true });
        await jest.runAllTimersAsync();

        await expect(submitBugReport({ description: "A" })).rejects.toBe(
          offline,
        );
        expect(lastId()).toBe(first);
      } finally {
        jest.useRealTimers();
      }
    });
  });

  it.each([
    [{ code: "unavailable" }, true],
    [{ code: "deadline-exceeded" }, true],
    [{ code: "permission-denied" }, false],
    [null, false],
  ])("届いたか分からない失敗かを判定する: %p → %p", (error, expected) => {
    expect(isReportUnconfirmed(error)).toBe(expected);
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
      expect(mockSet).not.toHaveBeenCalled();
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
      expect(mockSet).not.toHaveBeenCalled();
    });

    it("枠が不足した場合はエラーを伝播し、本文だけでは送信しない", async () => {
      const file = new File(["image"], "shot.png", { type: "image/png" });
      const error = { code: "functions/resource-exhausted" };
      mockCallable.mockRejectedValueOnce(error);

      await expect(
        submitBugReport({ description: "本文" }, [file]),
      ).rejects.toBe(error);
      expect(mockSet).not.toHaveBeenCalled();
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
      expect(mockSet).not.toHaveBeenCalled();
    });

    it("画像が空の配列なら、callable を使わずに Firestore に保存する", async () => {
      await submitBugReport({ description: "内容", stepsToReproduce: "" }, []);
      expect(mockSet).toHaveBeenCalledTimes(1);
      expect(functions.httpsCallable).not.toHaveBeenCalled();
    });
  });
});
