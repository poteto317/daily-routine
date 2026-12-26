/** @jest-environment node */
import { processBugReport } from "../processBugReport";
import { shouldSkipProcessing } from "../shouldSkipProcessing";
import type { ProcessableBugReport } from "../types";

const pendingReport: ProcessableBugReport = {
  uid: "user-1",
  description: "不具合の内容",
  status: "pending",
};

const allowOwner = async () => "allowed" as const;

describe("processBugReport", () => {
  it("pending 報告を claimProcessing → createIssue → issued の順に処理する", async () => {
    const claimProcessing = jest.fn().mockResolvedValue(true);
    const createIssue = jest.fn().mockResolvedValue({
      issueNumber: 7,
      issueUrl: "https://example.com/issues/7",
    });
    const updateReport = jest.fn().mockResolvedValue(undefined);

    const result = await processBugReport(pendingReport, {
      checkOwnerAllowed: allowOwner,
      claimProcessing,
      createIssue,
      updateReport,
      now: () => "server-timestamp",
    });

    expect(result).toBe("issued");
    expect(claimProcessing).toHaveBeenCalledTimes(1);
    expect(createIssue).toHaveBeenCalledTimes(1);
    expect(updateReport).toHaveBeenCalledTimes(1);
    expect(updateReport.mock.calls[0][0]).toEqual({
      status: "issued",
      issueNumber: 7,
      issueUrl: "https://example.com/issues/7",
      updatedAt: "server-timestamp",
    });
  });

  it("status が終端状態（issued）の場合はスキップする（冪等性）", async () => {
    const claimProcessing = jest.fn();
    const createIssue = jest.fn();
    const updateReport = jest.fn();

    const result = await processBugReport(
      { ...pendingReport, status: "issued" },
      {
        checkOwnerAllowed: allowOwner,
        claimProcessing,
        createIssue,
        updateReport,
      },
    );

    expect(result).toBe("skipped");
    expect(claimProcessing).not.toHaveBeenCalled();
    expect(createIssue).not.toHaveBeenCalled();
    expect(updateReport).not.toHaveBeenCalled();
  });

  it("status が終端状態（error）の場合はスキップする（冪等性）", async () => {
    const claimProcessing = jest.fn();
    const createIssue = jest.fn();
    const updateReport = jest.fn();

    const result = await processBugReport(
      { ...pendingReport, status: "error" },
      {
        checkOwnerAllowed: allowOwner,
        claimProcessing,
        createIssue,
        updateReport,
      },
    );

    expect(result).toBe("skipped");
    expect(claimProcessing).not.toHaveBeenCalled();
    expect(createIssue).not.toHaveBeenCalled();
    expect(updateReport).not.toHaveBeenCalled();
  });

  it("既に issueNumber がある場合はスキップする（二重作成防止）", async () => {
    const claimProcessing = jest.fn();
    const createIssue = jest.fn();
    const updateReport = jest.fn();

    const result = await processBugReport(
      { ...pendingReport, issueNumber: 1 },
      {
        checkOwnerAllowed: allowOwner,
        claimProcessing,
        createIssue,
        updateReport,
      },
    );

    expect(result).toBe("skipped");
    expect(claimProcessing).not.toHaveBeenCalled();
    expect(createIssue).not.toHaveBeenCalled();
    expect(updateReport).not.toHaveBeenCalled();
  });

  it.each([
    ["匿名相当", "anonymous_not_allowed" as const],
    ["ユーザー未存在相当", "anonymous_not_allowed" as const],
    ["getUser 失敗相当", "anonymous_not_allowed" as const],
  ])(
    "checkOwnerAllowed が %s のとき claim せず errorCode を書いて error を返す",
    async (_label, access) => {
      const claimProcessing = jest.fn();
      const createIssue = jest.fn();
      const updateReport = jest.fn().mockResolvedValue(undefined);
      const checkOwnerAllowed = jest.fn().mockResolvedValue(access);

      const result = await processBugReport(pendingReport, {
        checkOwnerAllowed,
        claimProcessing,
        createIssue,
        updateReport,
        now: () => "server-timestamp",
      });

      expect(result).toBe("error");
      expect(claimProcessing).not.toHaveBeenCalled();
      expect(createIssue).not.toHaveBeenCalled();
      expect(updateReport).toHaveBeenCalledWith({
        status: "error",
        errorCode: "anonymous_not_allowed",
        updatedAt: "server-timestamp",
      });
    },
  );

  it("rejectAnonymousOwner が false ならスキップし updateReport しない", async () => {
    const claimProcessing = jest.fn();
    const createIssue = jest.fn();
    const updateReport = jest.fn();
    const rejectAnonymousOwner = jest.fn().mockResolvedValue(false);

    const result = await processBugReport(pendingReport, {
      checkOwnerAllowed: async () => "anonymous_not_allowed",
      rejectAnonymousOwner,
      claimProcessing,
      createIssue,
      updateReport,
      now: () => "server-timestamp",
    });

    expect(result).toBe("skipped");
    expect(rejectAnonymousOwner).toHaveBeenCalledTimes(1);
    expect(updateReport).not.toHaveBeenCalled();
    expect(claimProcessing).not.toHaveBeenCalled();
  });

  it("claimProcessing が false を返した場合はスキップする", async () => {
    const claimProcessing = jest.fn().mockResolvedValue(false);
    const createIssue = jest.fn();
    const updateReport = jest.fn();

    const result = await processBugReport(pendingReport, {
      checkOwnerAllowed: allowOwner,
      claimProcessing,
      createIssue,
      updateReport,
    });

    expect(result).toBe("skipped");
    expect(claimProcessing).toHaveBeenCalledTimes(1);
    expect(createIssue).not.toHaveBeenCalled();
    expect(updateReport).not.toHaveBeenCalled();
  });

  it("claimProcessing が例外を throw した場合は createIssue を呼ばずに例外が伝播する", async () => {
    const claimProcessing = jest
      .fn()
      .mockRejectedValue(new Error("Firestore down"));
    const createIssue = jest.fn();
    const updateReport = jest.fn();

    await expect(
      processBugReport(pendingReport, {
        checkOwnerAllowed: allowOwner,
        claimProcessing,
        createIssue,
        updateReport,
      }),
    ).rejects.toThrow("Firestore down");
    // status は "pending" のままなのでリトライ時に再処理される
    expect(createIssue).not.toHaveBeenCalled();
    expect(updateReport).not.toHaveBeenCalled();
  });

  it("Issue 作成に失敗した場合は error を書き戻す", async () => {
    const claimProcessing = jest.fn().mockResolvedValue(true);
    const createIssue = jest
      .fn()
      .mockRejectedValue(new Error("GitHub API への Issue 作成に失敗しました"));
    const updateReport = jest.fn().mockResolvedValue(undefined);

    const result = await processBugReport(pendingReport, {
      checkOwnerAllowed: allowOwner,
      claimProcessing,
      createIssue,
      updateReport,
    });

    expect(result).toBe("error");
    expect(updateReport).toHaveBeenCalledTimes(1);
    expect(updateReport.mock.calls[0][0]).toEqual({
      status: "error",
      errorMessage: "GitHub API への Issue 作成に失敗しました",
    });
  });

  it("now 未指定なら issued / error に updatedAt を付与しない", async () => {
    const claimProcessing = jest.fn().mockResolvedValue(true);
    const createIssue = jest
      .fn()
      .mockResolvedValue({ issueNumber: 1, issueUrl: "u" });
    const updateReport = jest.fn().mockResolvedValue(undefined);

    await processBugReport(pendingReport, {
      checkOwnerAllowed: allowOwner,
      claimProcessing,
      createIssue,
      updateReport,
    });

    expect(updateReport).toHaveBeenCalledTimes(1);
    expect(updateReport.mock.calls[0][0]).toEqual({
      status: "issued",
      issueNumber: 1,
      issueUrl: "u",
    });
  });

  it("status が processing でも claimProcessing で stuck と判定されれば処理を続行する", async () => {
    // stuck な processing は claimProcessing が true を返す（再取得）→ 処理続行
    const claimProcessing = jest.fn().mockResolvedValue(true);
    const createIssue = jest
      .fn()
      .mockResolvedValue({ issueNumber: 9, issueUrl: "u9" });
    const updateReport = jest.fn().mockResolvedValue(undefined);

    const result = await processBugReport(
      { ...pendingReport, status: "processing" },
      {
        checkOwnerAllowed: allowOwner,
        claimProcessing,
        createIssue,
        updateReport,
      },
    );

    expect(result).toBe("issued");
    expect(claimProcessing).toHaveBeenCalledTimes(1);
    expect(createIssue).toHaveBeenCalledTimes(1);
  });

  it("status が processing で claimProcessing が false を返した場合はスキップする", async () => {
    // fresh な processing は claimProcessing が false を返す → スキップ
    const claimProcessing = jest.fn().mockResolvedValue(false);
    const createIssue = jest.fn();
    const updateReport = jest.fn();

    const result = await processBugReport(
      { ...pendingReport, status: "processing" },
      {
        checkOwnerAllowed: allowOwner,
        claimProcessing,
        createIssue,
        updateReport,
      },
    );

    expect(result).toBe("skipped");
    expect(claimProcessing).toHaveBeenCalledTimes(1);
    expect(createIssue).not.toHaveBeenCalled();
    expect(updateReport).not.toHaveBeenCalled();
  });

  it("Error 以外の例外が投げられた場合は String() でエラーメッセージを書き戻す", async () => {
    const claimProcessing = jest.fn().mockResolvedValue(true);
    const createIssue = jest.fn().mockRejectedValue("string error");
    const updateReport = jest.fn().mockResolvedValue(undefined);

    const result = await processBugReport(pendingReport, {
      checkOwnerAllowed: allowOwner,
      claimProcessing,
      createIssue,
      updateReport,
    });

    expect(result).toBe("error");
    expect(updateReport).toHaveBeenCalledTimes(1);
    expect(updateReport.mock.calls[0][0]).toEqual({
      status: "error",
      errorMessage: "string error",
    });
  });

  it("失敗時も now が指定されていれば error に updatedAt を付与する", async () => {
    const claimProcessing = jest.fn().mockResolvedValue(true);
    const createIssue = jest.fn().mockRejectedValue(new Error("失敗"));
    const updateReport = jest.fn().mockResolvedValue(undefined);

    await processBugReport(pendingReport, {
      checkOwnerAllowed: allowOwner,
      claimProcessing,
      createIssue,
      updateReport,
      now: () => "server-timestamp",
    });

    expect(updateReport).toHaveBeenCalledTimes(1);
    expect(updateReport.mock.calls[0][0]).toEqual({
      status: "error",
      errorMessage: "失敗",
      updatedAt: "server-timestamp",
    });
  });

  it("createIssue 成功後に issued 書き戻しが失敗した場合、例外が伝播する", async () => {
    const claimProcessing = jest.fn().mockResolvedValue(true);
    const createIssue = jest
      .fn()
      .mockResolvedValue({ issueNumber: 1, issueUrl: "u" });
    // issued: 失敗、error 書き戻し: 失敗
    const updateReport = jest
      .fn()
      .mockRejectedValue(new Error("Firestore down"));

    await expect(
      processBugReport(pendingReport, {
        checkOwnerAllowed: allowOwner,
        claimProcessing,
        createIssue,
        updateReport,
      }),
    ).rejects.toThrow("Firestore down");
    // issued(失敗) + error 書き戻し(失敗)
    expect(updateReport).toHaveBeenCalledTimes(2);
  });

  it("成功パスの updateReport 失敗後、エラー書き戻しに issueNumber/issueUrl が含まれる", async () => {
    const claimProcessing = jest.fn().mockResolvedValue(true);
    const createIssue = jest
      .fn()
      .mockResolvedValue({ issueNumber: 1, issueUrl: "u" });
    const updateReport = jest
      .fn()
      .mockRejectedValue(new Error("Firestore down"));

    await expect(
      processBugReport(pendingReport, {
        checkOwnerAllowed: allowOwner,
        claimProcessing,
        createIssue,
        updateReport,
      }),
    ).rejects.toThrow("Firestore down");

    // 2 回目: issued 書き戻し失敗後のエラー書き戻しに issueNumber/issueUrl を含む
    expect(updateReport.mock.calls[1][0]).toEqual({
      status: "error",
      issueNumber: 1,
      issueUrl: "u",
      errorMessage: "Firestore down",
    });
  });

  it("成功後の issued 書き戻し失敗時、エラー書き戻しが成功すれば例外が伝播する", async () => {
    const claimProcessing = jest.fn().mockResolvedValue(true);
    const createIssue = jest
      .fn()
      .mockResolvedValue({ issueNumber: 5, issueUrl: "https://example.com/5" });
    let callCount = 0;
    const updateReport = jest.fn().mockImplementation(async () => {
      callCount++;
      if (callCount === 1) throw new Error("issued write failed"); // issued: 失敗
      // 2 回目（エラー書き戻し）は成功
    });

    await expect(
      processBugReport(pendingReport, {
        checkOwnerAllowed: allowOwner,
        claimProcessing,
        createIssue,
        updateReport,
      }),
    ).rejects.toThrow("issued write failed");

    expect(updateReport).toHaveBeenCalledTimes(2);
    expect(updateReport.mock.calls[1][0]).toEqual({
      status: "error",
      issueNumber: 5,
      issueUrl: "https://example.com/5",
      errorMessage: "issued write failed",
    });
  });

  it("復旧も失敗した場合は最初の例外を保ち、再起票しない", async () => {
    const issue = { issueNumber: 7, issueUrl: "https://example.com/items/7" };
    const createIssue = jest.fn().mockResolvedValue({ ...issue, extra: true });
    const failure = new Error("first write failed");
    const updateReport = jest
      .fn()
      .mockRejectedValueOnce(failure)
      .mockRejectedValueOnce(new Error("recovery failed"));

    await expect(
      processBugReport(pendingReport, {
        checkOwnerAllowed: allowOwner,
        claimProcessing: async () => true,
        createIssue,
        updateReport,
        now: jest.fn().mockReturnValueOnce(1).mockReturnValueOnce(2),
      }),
    ).rejects.toBe(failure);

    expect(createIssue).toHaveBeenCalledTimes(1);
    expect(updateReport.mock.calls).toEqual([
      [{ status: "issued", ...issue, updatedAt: 1 }],
      [
        {
          status: "error",
          ...issue,
          errorMessage: failure.message,
          updatedAt: 2,
        },
      ],
    ]);
  });

  it("createIssue 失敗後にエラー書き戻しの updateReport も失敗した場合、例外が伝播する", async () => {
    const claimProcessing = jest.fn().mockResolvedValue(true);
    const createIssue = jest.fn().mockRejectedValue(new Error("GitHub失敗"));
    const updateReport = jest
      .fn()
      .mockRejectedValue(new Error("Firestore down"));

    await expect(
      processBugReport(pendingReport, {
        checkOwnerAllowed: allowOwner,
        claimProcessing,
        createIssue,
        updateReport,
      }),
    ).rejects.toThrow("Firestore down");
    // error 書き戻し(失敗)
    expect(updateReport).toHaveBeenCalledTimes(1);
    expect(updateReport.mock.calls[0][0]).toMatchObject({
      status: "error",
      errorMessage: "GitHub失敗",
    });
  });

  it("undefined が throw された場合は errorMessage が 'undefined' になる", async () => {
    const claimProcessing = jest.fn().mockResolvedValue(true);
    const createIssue = jest.fn().mockRejectedValue(undefined);
    const updateReport = jest.fn().mockResolvedValue(undefined);

    const result = await processBugReport(pendingReport, {
      checkOwnerAllowed: allowOwner,
      claimProcessing,
      createIssue,
      updateReport,
    });

    expect(result).toBe("error");
    expect(updateReport).toHaveBeenCalledTimes(1);
    expect(updateReport.mock.calls[0][0]).toMatchObject({
      errorMessage: "undefined",
    });
  });
});

describe("processBugReport — Claude による整形（draftIssue）", () => {
  const issueResult = { issueNumber: 1, issueUrl: "u" };
  const draft = {
    title: "保存できない",
    body: "## 報告・問い合わせの内容\n\n要約本文",
  };

  const makeDeps = (draftIssue?: jest.Mock) => ({
    checkOwnerAllowed: allowOwner,
    claimProcessing: jest.fn().mockResolvedValue(true),
    createIssue: jest.fn().mockResolvedValue(issueResult),
    updateReport: jest.fn().mockResolvedValue(undefined),
    draftIssue,
  });

  it("draftIssue が draft を返したら、その内容で Issue を作成する", async () => {
    const deps = makeDeps(jest.fn().mockResolvedValue(draft));

    await processBugReport(pendingReport, deps);

    expect(deps.draftIssue).toHaveBeenCalledWith(pendingReport, []);
    const content = deps.createIssue.mock.calls[0][0];
    expect(content.title).toBe("[アプリからの報告] 保存できない");
    expect(content.body).toContain("要約本文");
  });

  it("draftIssue が null を返したら従来の内容で Issue を作成する", async () => {
    const deps = makeDeps(jest.fn().mockResolvedValue(null));

    await processBugReport(pendingReport, deps);

    const content = deps.createIssue.mock.calls[0][0];
    expect(content.title).toBe("[アプリからの報告] 不具合の内容");
    expect(content.body).toContain(
      "> このアイテムはアプリの「報告・問い合わせ」から自動生成されました。",
    );
  });

  it("draftIssue が例外を投げても従来の内容で Issue を作成し issued を返す", async () => {
    const deps = makeDeps(jest.fn().mockRejectedValue(new Error("boom")));

    const result = await processBugReport(pendingReport, deps);

    expect(result).toBe("issued");
    expect(deps.createIssue).toHaveBeenCalledTimes(1);
    expect(deps.createIssue.mock.calls[0][0].title).toBe(
      "[アプリからの報告] 不具合の内容",
    );
  });

  it("claimProcessing が false なら draftIssue を呼ばない", async () => {
    const deps = makeDeps(jest.fn().mockResolvedValue(draft));
    deps.claimProcessing.mockResolvedValue(false);

    await processBugReport(pendingReport, deps);

    expect(deps.draftIssue).not.toHaveBeenCalled();
  });

  it("スキップ対象（status が issued）なら draftIssue を呼ばない", async () => {
    const deps = makeDeps(jest.fn().mockResolvedValue(draft));

    await processBugReport({ ...pendingReport, status: "issued" }, deps);

    expect(deps.draftIssue).not.toHaveBeenCalled();
  });

  it("draftIssue 未指定なら従来の内容で Issue を作成する", async () => {
    const deps = makeDeps();

    await processBugReport(pendingReport, deps);

    expect(deps.createIssue.mock.calls[0][0].title).toBe(
      "[アプリからの報告] 不具合の内容",
    );
  });
});

describe("processBugReport — 画像の解決と埋め込み（resolveImages）", () => {
  const issueResult = { issueNumber: 1, issueUrl: "u" };
  const resolvedImg = {
    mediaType: "image/png" as const,
    data: Buffer.from("png"),
    url: "https://example.test/shot1.png",
  };

  it("resolveImages がある場合、ロック取得後に呼ばれ、結果が draftIssue と Issue 本文に渡る", async () => {
    const resolveImages = jest.fn().mockResolvedValue({
      images: [resolvedImg],
      skippedCount: 0,
    });
    const draftIssue = jest.fn().mockResolvedValue({
      title: "整形タイトル",
      body: "## 報告・問い合わせの内容\n\n整形本文",
    });
    const createIssue = jest.fn().mockResolvedValue(issueResult);

    const result = await processBugReport(pendingReport, {
      checkOwnerAllowed: allowOwner,
      claimProcessing: jest.fn().mockResolvedValue(true),
      resolveImages,
      draftIssue,
      createIssue,
      updateReport: jest.fn().mockResolvedValue(undefined),
    });

    expect(result).toBe("issued");
    expect(resolveImages).toHaveBeenCalledWith(pendingReport);
    expect(draftIssue).toHaveBeenCalledWith(pendingReport, [resolvedImg]);
    const content = createIssue.mock.calls[0][0];
    expect(content.body).toContain("## スクリーンショット");
    expect(content.body).toContain(
      "[スクリーンショット 1](https://example.test/shot1.png)",
    );
  });

  it("resolveImages の skippedCount が本文の注記に反映される", async () => {
    const resolveImages = jest.fn().mockResolvedValue({
      images: [resolvedImg],
      skippedCount: 2,
    });
    const createIssue = jest.fn().mockResolvedValue(issueResult);

    await processBugReport(pendingReport, {
      checkOwnerAllowed: allowOwner,
      claimProcessing: jest.fn().mockResolvedValue(true),
      resolveImages,
      createIssue,
      updateReport: jest.fn().mockResolvedValue(undefined),
    });

    const content = createIssue.mock.calls[0][0];
    expect(content.body).toContain(
      "[スクリーンショット 1](https://example.test/shot1.png)",
    );
    expect(content.body).toContain(
      "（添付された画像 2 枚を取得できなかったため掲載していません）",
    );
  });

  it("claimProcessing が false または shouldSkipProcessing が true の場合は resolveImages を呼ばない", async () => {
    const resolveImages = jest.fn();
    await processBugReport(pendingReport, {
      checkOwnerAllowed: allowOwner,
      claimProcessing: jest.fn().mockResolvedValue(false),
      resolveImages,
      createIssue: jest.fn(),
      updateReport: jest.fn(),
    });
    expect(resolveImages).not.toHaveBeenCalled();

    await processBugReport(
      { ...pendingReport, status: "issued" },
      {
        checkOwnerAllowed: allowOwner,
        claimProcessing: jest.fn().mockResolvedValue(true),
        resolveImages,
        createIssue: jest.fn(),
        updateReport: jest.fn(),
      },
    );
    expect(resolveImages).not.toHaveBeenCalled();
  });

  it("resolveImages が例外を投げた場合でも起票は続行し、参照されていた枚数分の取得失敗注記を出す", async () => {
    const resolveImages = jest
      .fn()
      .mockRejectedValue(new Error("storage error"));
    const createIssue = jest.fn().mockResolvedValue(issueResult);
    const reportWithImages: ProcessableBugReport = {
      ...pendingReport,
      images: [{ path: "a" }, { path: "b" }],
    };

    const result = await processBugReport(reportWithImages, {
      checkOwnerAllowed: allowOwner,
      claimProcessing: jest.fn().mockResolvedValue(true),
      resolveImages,
      createIssue,
      updateReport: jest.fn().mockResolvedValue(undefined),
    });

    expect(result).toBe("issued");
    expect(createIssue.mock.calls[0][0].body).toContain(
      "（添付された画像 2 枚を取得できなかったため掲載していません）",
    );
  });

  it("draftIssue が画像つきでも null を返した場合は従来の本文にスクリーンショット節を載せて起票する", async () => {
    const resolveImages = jest.fn().mockResolvedValue({
      images: [resolvedImg],
      skippedCount: 0,
    });
    const draftIssue = jest.fn().mockResolvedValue(null);
    const createIssue = jest.fn().mockResolvedValue(issueResult);

    await processBugReport(pendingReport, {
      checkOwnerAllowed: allowOwner,
      claimProcessing: jest.fn().mockResolvedValue(true),
      resolveImages,
      draftIssue,
      createIssue,
      updateReport: jest.fn().mockResolvedValue(undefined),
    });

    const content = createIssue.mock.calls[0][0];
    expect(content.title).toBe("[アプリからの報告] 不具合の内容");
    expect(content.body).toContain(
      "[スクリーンショット 1](https://example.test/shot1.png)",
    );
  });
});

describe("shouldSkipProcessing", () => {
  it("status が pending で issueNumber がなければ false を返す", () => {
    expect(
      shouldSkipProcessing({ uid: "u", description: "d", status: "pending" }),
    ).toBe(false);
  });

  it("status が issued なら true を返す（終端状態）", () => {
    expect(
      shouldSkipProcessing({ uid: "u", description: "d", status: "issued" }),
    ).toBe(true);
  });

  it("status が processing でも false を返す（claimProcessing で stuck 判定する）", () => {
    expect(
      shouldSkipProcessing({
        uid: "u",
        description: "d",
        status: "processing",
      }),
    ).toBe(false);
  });

  it("status が error なら true を返す（終端状態）", () => {
    expect(
      shouldSkipProcessing({ uid: "u", description: "d", status: "error" }),
    ).toBe(true);
  });

  it("issueNumber が付与されていれば pending でも true を返す", () => {
    expect(
      shouldSkipProcessing({
        uid: "u",
        description: "d",
        status: "pending",
        issueNumber: 1,
      }),
    ).toBe(true);
  });

  it("issueNumber が 0 の場合は true を返す（0 != null は true、GitHub Issue は 1 始まり）", () => {
    expect(
      shouldSkipProcessing({
        uid: "u",
        description: "d",
        status: "pending",
        issueNumber: 0,
      }),
    ).toBe(true);
  });
});
