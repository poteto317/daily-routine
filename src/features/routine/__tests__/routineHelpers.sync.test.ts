import "./routineHelpers.test.setup";

jest.mock("@/features/notification", () => ({
  hasNotificationPermission: jest.fn(),
}));

import { deleteFCMToken } from "@/lib/firebase";
import { setCurrentUserId } from "@/lib/storage/core";
import { hasNotificationPermission } from "@/features/notification";
import { syncRoutinesToFirebase } from "../helpers";
import {
  baseRoutine,
  mockGetFCMToken,
  mockAuth,
  makeAuthUser,
  setupRoutineHelpersDefaults,
} from "./routineHelpers.test.setup";

const mockHasNotificationPermission =
  hasNotificationPermission as jest.MockedFunction<
    typeof hasNotificationPermission
  >;

const ownerMismatch = () => ({
  ok: false,
  status: 403,
  json: async () => ({ code: "subscription-owner-mismatch" }),
});
const succeeded = () => ({
  ok: true,
  json: async () => ({ success: true }),
});

describe("routine helpers sync", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    setupRoutineHelpersDefaults();
    mockHasNotificationPermission.mockReturnValue(true);
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  describe("起動時の照会が終わる前の編集", () => {
    let finishLookup!: (uid: string | null) => void;
    const sentTitles = () =>
      jest
        .mocked(global.fetch)
        .mock.calls.map(
          ([, init]) => JSON.parse(init?.body as string).routines[0].title,
        );
    const send = (title: string) =>
      syncRoutinesToFirebase([{ ...baseRoutine, title }], "https://test.com");

    beforeEach(() => {
      mockAuth.currentUser = null;
      mockAuth.authStateReady.mockReturnValue(
        new Promise<void>((resolve) => {
          finishLookup = (uid) => {
            mockAuth.currentUser = uid ? makeAuthUser(uid) : null;
            resolve();
          };
        }),
      );
      mockGetFCMToken.mockReset();
      mockGetFCMToken.mockResolvedValue("token");
      global.fetch = jest.fn().mockImplementation(async () => succeeded());
    });

    it("照会が終わってから、編集した順に送る", async () => {
      const results = [send("1 回目"), send("2 回目")];
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(global.fetch).not.toHaveBeenCalled();

      finishLookup("routine-owner");
      await expect(Promise.all(results)).resolves.toEqual([true, true]);
      expect(sentTitles()).toEqual(["1 回目", "2 回目"]);
    });

    it("ユーザーが分かってから照会が終わるまでの編集も、前の編集を追い越さない", async () => {
      const first = send("1 回目");
      mockAuth.currentUser = makeAuthUser("routine-owner");
      const owner = mockAuth.currentUser;
      const second = send("2 回目");
      await new Promise((resolve) => setTimeout(resolve, 0));

      finishLookup("routine-owner");
      mockAuth.currentUser = owner;
      await expect(Promise.all([first, second])).resolves.toEqual([true, true]);
      expect(sentTitles()).toEqual(["1 回目", "2 回目"]);
    });

    it.each([null, "new-owner"])(
      "照会の結果が編集した人と違えば送らない（%s）",
      async (uid) => {
        const result = send("編集");
        finishLookup(uid);
        await expect(result).resolves.toBe(false);
        expect(global.fetch).not.toHaveBeenCalled();
      },
    );
  });

  it("通知未許可ならトークン取得と送信を行わずfalseを返す", async () => {
    mockHasNotificationPermission.mockReturnValue(false);

    await expect(
      syncRoutinesToFirebase([baseRoutine], "https://test.com"),
    ).resolves.toBe(false);

    expect(mockGetFCMToken).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("トークンなし・URLなし・API失敗/成功を判定する", async () => {
    mockGetFCMToken.mockRejectedValueOnce(new Error("No token"));
    await expect(
      syncRoutinesToFirebase([baseRoutine], "https://test.com"),
    ).resolves.toBe(false);

    mockGetFCMToken.mockResolvedValueOnce("token");
    await expect(syncRoutinesToFirebase([baseRoutine])).resolves.toBe(false);

    mockGetFCMToken.mockResolvedValueOnce("token");
    global.fetch = jest
      .fn()
      .mockResolvedValue({ ok: false, status: 500, statusText: "err" });
    await expect(
      syncRoutinesToFirebase([baseRoutine], "https://test.com"),
    ).resolves.toBe(false);

    mockGetFCMToken.mockResolvedValueOnce("token");
    global.fetch = jest
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ success: true }) });
    await expect(
      syncRoutinesToFirebase([baseRoutine], "https://test.com"),
    ).resolves.toBe(true);
  });
});

describe("syncRoutinesToFirebase の失敗経路と応答の検証", () => {
  const originalFetch = global.fetch;
  let mockFetch: jest.Mock;

  beforeEach(() => {
    setupRoutineHelpersDefaults();
    mockHasNotificationPermission.mockReturnValue(true);
    mockGetFCMToken.mockResolvedValue("token");
    mockFetch = jest.fn();
    global.fetch = mockFetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  /** ok な応答で、本文として body を返す */
  const respondWith = (body: unknown) =>
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => body });

  it("トークンとルーティンを JSON で POST する", async () => {
    respondWith({ success: true });

    await syncRoutinesToFirebase([baseRoutine], "https://test.com");

    expect(mockFetch).toHaveBeenCalledWith("https://test.com/syncRoutines", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer firebase-id-token",
      },
      redirect: "error",
      signal: expect.any(AbortSignal),
      body: JSON.stringify({
        token: "token",
        routines: [
          {
            id: baseRoutine.id,
            title: baseRoutine.title,
            startTime: baseRoutine.startTime,
            daysOfWeek: baseRoutine.daysOfWeek,
            notificationMinutes: baseRoutine.notificationMinutes,
          },
        ],
      }),
    });
  });

  it("Firebase 未認証なら端末トークン取得も通信もしない", async () => {
    mockAuth.currentUser = null;
    await expect(
      syncRoutinesToFirebase([baseRoutine], "https://test.com"),
    ).resolves.toBe(false);
    expect(mockGetFCMToken).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("HTTP の外部宛先へ認証情報を送らない", async () => {
    await expect(
      syncRoutinesToFirebase([baseRoutine], "http://test.com"),
    ).resolves.toBe(false);
    expect(mockGetFCMToken).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("ループバックの Emulator パスを保持する", async () => {
    respondWith({ success: true });
    await expect(
      syncRoutinesToFirebase(
        [baseRoutine],
        "http://127.0.0.1:5001/demo/asia-northeast1/",
      ),
    ).resolves.toBe(true);
    expect(mockFetch.mock.calls[0][0]).toBe(
      "http://127.0.0.1:5001/demo/asia-northeast1/syncRoutines",
    );
  });

  it.each(["new-owner", "routine-owner"])(
    "認証情報の取得中にセッションが変わったら送信しない（%s）",
    async (nextUid) => {
      mockAuth.currentUser?.getIdToken.mockImplementationOnce(async () => {
        mockAuth.currentUser = makeAuthUser(nextUid);
        setCurrentUserId(nextUid);
        return "old-id-token";
      });

      await expect(
        syncRoutinesToFirebase([baseRoutine], "https://test.com"),
      ).resolves.toBe(false);
      expect(mockFetch).not.toHaveBeenCalled();
    },
  );

  it.each(["new-owner", "routine-owner"])(
    "キュー待機中にセッションが変わった処理は送信しない（%s）",
    async (nextUid) => {
      let completeRequest: (value: object) => void = () => undefined;
      let signalStarted: () => void = () => undefined;
      const started = new Promise<void>((resolve) => {
        signalStarted = resolve;
      });
      mockFetch.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            completeRequest = resolve;
            signalStarted();
          }),
      );
      const first = syncRoutinesToFirebase([baseRoutine], "https://test.com");
      await started;
      const queued = syncRoutinesToFirebase([], "https://test.com");
      mockAuth.currentUser = makeAuthUser(nextUid);
      setCurrentUserId(nextUid);
      completeRequest({ ok: true, json: async () => ({ success: true }) });
      await expect(first).resolves.toBe(true);
      await expect(queued).resolves.toBe(false);
      expect(mockFetch).toHaveBeenCalledTimes(1);
    },
  );

  it("所有者不一致だけ端末登録を更新し、同じ本人のまま一度だけ再試行する", async () => {
    mockGetFCMToken
      .mockResolvedValueOnce("old-device")
      .mockResolvedValueOnce("old-device")
      .mockResolvedValueOnce("updated-device");
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({ code: "subscription-owner-mismatch" }),
    });
    respondWith({ success: true });
    await expect(
      syncRoutinesToFirebase([baseRoutine], "https://test.com"),
    ).resolves.toBe(true);
    expect(deleteFCMToken).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(mockFetch.mock.calls[1][1].body).token).toBe(
      "updated-device",
    );
  });

  it("別の理由の 403 では端末登録を変更しない", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({ error: "Forbidden" }),
    });
    await expect(
      syncRoutinesToFirebase([baseRoutine], "https://test.com"),
    ).resolves.toBe(false);
    expect(deleteFCMToken).not.toHaveBeenCalled();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("呼び出し元の UID が現在と異なれば同期を始めない", async () => {
    await expect(
      syncRoutinesToFirebase(
        [baseRoutine],
        "https://test.com",
        "previous-owner",
      ),
    ).resolves.toBe(false);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("トークンが空文字なら送信せずに false を返す", async () => {
    mockGetFCMToken.mockResolvedValueOnce("");

    await expect(
      syncRoutinesToFirebase([baseRoutine], "https://test.com"),
    ).resolves.toBe(false);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("通信に失敗したら拒否せず false を返す", async () => {
    mockFetch.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    await expect(
      syncRoutinesToFirebase([baseRoutine], "https://test.com"),
    ).resolves.toBe(false);
  });

  it("本文が JSON として読めなければ false を返す", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => {
        throw new SyntaxError("Unexpected token <");
      },
    });

    await expect(
      syncRoutinesToFirebase([baseRoutine], "https://test.com"),
    ).resolves.toBe(false);
  });

  it.each([
    ["success が文字列の true", { success: "true" }],
    ["success が 1", { success: 1 }],
    ["success が false", { success: false }],
    ["success が無い", {}],
    ["本文が null", null],
  ])(
    "%s なら false を返す（厳密に true のときだけ成功）",
    async (_label, body) => {
      respondWith(body);

      await expect(
        syncRoutinesToFirebase([baseRoutine], "https://test.com"),
      ).resolves.toBe(false);
    },
  );
});

describe("所有者不一致の後の再登録", () => {
  const originalFetch = global.fetch;
  const mockDeleteFCMToken = jest.mocked(deleteFCMToken);
  let mockFetch: jest.Mock;

  const switchSession = (uid: string) => {
    mockAuth.currentUser = makeAuthUser(uid);
    setCurrentUserId(uid);
  };
  const sync = () => syncRoutinesToFirebase([baseRoutine], "https://test.com");
  const sentToken = (index: number) =>
    JSON.parse(mockFetch.mock.calls[index][1].body).token;
  // isCurrentOwner は Firebase のセッション（同じオブジェクトか）とアプリの UID の両方を見るので、片方だけ変わる場合も確かめる
  const sessionChanges: [string, () => void][] = [
    ["別の利用者", () => switchSession("new-owner")],
    ["同じ UID の別のセッション", () => switchSession("routine-owner")],
    ["アプリの UID だけ", () => setCurrentUserId("new-owner")],
  ];

  beforeEach(() => {
    setupRoutineHelpersDefaults();
    mockHasNotificationPermission.mockReturnValue(true);
    // clearAllMocks は Once で積んだ値を残すので、前のテストの使い残しを捨てる
    mockGetFCMToken.mockReset();
    mockGetFCMToken.mockResolvedValue("old-device");
    mockDeleteFCMToken.mockReset();
    mockDeleteFCMToken.mockResolvedValue(true);
    mockFetch = jest.fn().mockImplementation(async () => ownerMismatch());
    global.fetch = mockFetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it.each(sessionChanges)(
    "食い違いの応答を待つ間に利用者が変わったら取り直さない（%s）",
    async (_label, changeSession) => {
      mockFetch.mockImplementationOnce(async () => {
        changeSession();
        return ownerMismatch();
      });

      await expect(sync()).resolves.toBe(false);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockGetFCMToken).toHaveBeenCalledTimes(1);
      expect(mockDeleteFCMToken).not.toHaveBeenCalled();
    },
  );

  it.each(sessionChanges)(
    "トークンの取り直しを待つ間に利用者が変わったら削除も再送もしない（%s）",
    async (_label, changeSession) => {
      mockGetFCMToken
        .mockResolvedValueOnce("old-device")
        .mockImplementationOnce(async () => {
          changeSession();
          return "old-device";
        });

      await expect(sync()).resolves.toBe(false);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockGetFCMToken).toHaveBeenCalledTimes(2);
      expect(mockDeleteFCMToken).not.toHaveBeenCalled();
    },
  );

  it("端末登録の削除に失敗したら再送しない", async () => {
    mockGetFCMToken
      .mockResolvedValueOnce("old-device")
      .mockResolvedValueOnce("old-device")
      .mockResolvedValueOnce("new-device");
    mockFetch
      .mockImplementationOnce(async () => ownerMismatch())
      .mockImplementationOnce(async () => succeeded());
    mockDeleteFCMToken.mockResolvedValueOnce(false);

    await expect(sync()).resolves.toBe(false);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockGetFCMToken).toHaveBeenCalledTimes(2);
    expect(mockDeleteFCMToken).toHaveBeenCalledTimes(1);
  });

  it.each(sessionChanges)(
    "端末登録の削除を待つ間に利用者が変わったら取り直さない（%s）",
    async (_label, changeSession) => {
      mockDeleteFCMToken.mockImplementationOnce(async () => {
        changeSession();
        return true;
      });

      await expect(sync()).resolves.toBe(false);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockGetFCMToken).toHaveBeenCalledTimes(2);
      expect(mockDeleteFCMToken).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    // getFCMToken の型は string だが、実装が null を返す場合の !replacement の守りを通す
    ["空", null as unknown as string],
    ["元と同じ", "old-device"],
  ])(
    "削除の後に取り直したトークンが%sなら再送しない",
    async (_label, token) => {
      mockGetFCMToken
        .mockResolvedValueOnce("old-device")
        .mockResolvedValueOnce("old-device")
        .mockResolvedValueOnce(token);

      await expect(sync()).resolves.toBe(false);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockGetFCMToken).toHaveBeenCalledTimes(3);
      expect(mockDeleteFCMToken).toHaveBeenCalledTimes(1);
    },
  );

  it.each(sessionChanges)(
    "削除の後の取り直しを待つ間に利用者が変わったら再送しない（%s）",
    async (_label, changeSession) => {
      mockGetFCMToken
        .mockResolvedValueOnce("old-device")
        .mockResolvedValueOnce("old-device")
        .mockImplementationOnce(async () => {
          changeSession();
          return "new-device";
        });
      mockFetch
        .mockImplementationOnce(async () => ownerMismatch())
        .mockImplementationOnce(async () => succeeded());

      await expect(sync()).resolves.toBe(false);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockGetFCMToken).toHaveBeenCalledTimes(3);
      expect(mockDeleteFCMToken).toHaveBeenCalledTimes(1);
    },
  );

  it("取り直したトークンが元と違えば削除せずに送り直す", async () => {
    mockGetFCMToken
      .mockResolvedValueOnce("old-device")
      .mockResolvedValueOnce("new-device");
    mockFetch
      .mockImplementationOnce(async () => ownerMismatch())
      .mockImplementationOnce(async () => succeeded());

    await expect(sync()).resolves.toBe(true);
    expect(mockDeleteFCMToken).not.toHaveBeenCalled();
    expect(mockFetch).toHaveBeenCalledTimes(2);
    // 送り直しは、トークンだけを替えて、同じ宛先・認証・ルーティンで送る
    const [firstUrl, firstInit] = mockFetch.mock.calls[0];
    const [retryUrl, retryInit] = mockFetch.mock.calls[1];
    expect(retryUrl).toBe(firstUrl);
    expect(retryInit.headers).toEqual(firstInit.headers);
    expect(JSON.parse(retryInit.body)).toEqual({
      ...JSON.parse(firstInit.body),
      token: "new-device",
    });
  });

  // 本番の getFCMToken・deleteFCMToken は、失敗を false や空ではなく例外で返す
  it.each([
    [
      "削除",
      () => {
        mockDeleteFCMToken.mockRejectedValueOnce(new Error("delete failed"));
        mockGetFCMToken
          .mockResolvedValueOnce("old-device")
          .mockResolvedValueOnce("old-device")
          .mockResolvedValueOnce("new-device");
        mockFetch
          .mockImplementationOnce(async () => ownerMismatch())
          .mockImplementationOnce(async () => succeeded());
      },
      2,
    ],
    [
      "削除の後の取り直し",
      () => {
        mockGetFCMToken
          .mockResolvedValueOnce("old-device")
          .mockResolvedValueOnce("old-device")
          .mockRejectedValueOnce(new Error("no token"));
      },
      3,
    ],
  ])(
    "%sが例外になったら再送せず、次の同期は止まらない",
    async (_label, arrange, tokenCalls) => {
      arrange();

      await expect(sync()).resolves.toBe(false);
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockGetFCMToken).toHaveBeenCalledTimes(tokenCalls);
      expect(mockDeleteFCMToken).toHaveBeenCalledTimes(1);

      // 1 回目が途中で止まって使われずに残った値を捨て、次の同期だけの前提にする
      mockGetFCMToken.mockReset().mockResolvedValue("next-device");
      mockFetch.mockReset().mockImplementation(async () => succeeded());
      await expect(sync()).resolves.toBe(true);
      expect(sentToken(0)).toBe("next-device");
    },
  );

  it("送り直しも食い違いなら成功にせず、3 回目は送らない", async () => {
    mockGetFCMToken
      .mockResolvedValueOnce("old-device")
      .mockResolvedValueOnce("old-device")
      .mockResolvedValueOnce("new-device");

    await expect(sync()).resolves.toBe(false);
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(sentToken(1)).toBe("new-device");
    expect(mockDeleteFCMToken).toHaveBeenCalledTimes(1);
  });
});

describe("同期の宛先の例外と送信の順序", () => {
  const originalFetch = global.fetch;
  let mockFetch: jest.Mock;

  beforeEach(() => {
    setupRoutineHelpersDefaults();
    mockHasNotificationPermission.mockReturnValue(true);
    // clearAllMocks は Once で積んだ値を残すので、前のテストの使い残しを捨てる
    mockGetFCMToken.mockReset();
    mockGetFCMToken.mockResolvedValue("device");
    mockFetch = jest.fn().mockImplementation(async () => succeeded());
    global.fetch = mockFetch;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("宛先の URL が読めなければ例外を投げずに false を返す", async () => {
    await expect(
      syncRoutinesToFirebase([baseRoutine], "not a url"),
    ).resolves.toBe(false);
    expect(mockGetFCMToken).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("続けて呼んだ同期は前の送信が終わってから呼んだ順に送る", async () => {
    let completeFirst: () => void = () => undefined;
    mockFetch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          completeFirst = () => resolve(succeeded());
        }),
    );
    const secondRoutine = { ...baseRoutine, id: "2" };

    const first = syncRoutinesToFirebase([baseRoutine], "https://test.com");
    const second = syncRoutinesToFirebase([secondRoutine], "https://test.com");
    try {
      // 2 回目の送信は getFCMToken・getIdToken の待ちの後なので、待ちを流してから数える
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockGetFCMToken).toHaveBeenCalledTimes(1);
    } finally {
      // 途中で落ちても 1 回目を終え、モジュールの syncQueue が後ろのテストを止めないようにする
      completeFirst();
    }

    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(true);
    expect(
      mockFetch.mock.calls.map(
        ([, init]) => JSON.parse(init.body).routines[0].id,
      ),
    ).toEqual([baseRoutine.id, secondRoutine.id]);
  });
});
