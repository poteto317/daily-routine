import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useAuth } from "@/features/auth";
import { AccountAdminPage } from "../AccountAdminPage";
import * as accountService from "../accountService";
import type { Account } from "../types";

jest.mock("@/features/auth");
jest.mock("../accountService");

const service = jest.mocked(accountService);

const createAccount = (uid: string, displayName: string): Account => ({
  uid,
  email: `${uid}@example.com`,
  displayName,
  isAdmin: uid === "admin",
  isAnonymous: false,
  isTestUser: false,
  createdAt: "2026-03-07T00:00:00.000Z",
  updatedAt: "2026-03-07T00:00:00.000Z",
});

const ADMIN = createAccount("admin", "管理者の人");
const TARO = createAccount("taro", "太郎");
const LOAD_ERROR = "アカウント一覧の取得に失敗しました";

/** 次の一覧の取得を、resolve か reject を呼ぶまで止める */
const holdNextLoad = () => {
  const pending = Promise.withResolvers<Account[]>();
  service.getAccounts.mockReturnValueOnce(pending.promise);
  return pending;
};

const holdNextWrite = (
  write: "createAccountRecord" | "updateAccountRecord" | "deleteAccountRecord",
) => {
  const pending = Promise.withResolvers<void>();
  service[write].mockReturnValueOnce(pending.promise);
  return pending;
};

const settle = (action: () => void) =>
  act(async () => {
    action();
    // 続きの処理（書き込み → 読み直し）が始まるまで待つ
    await new Promise((resolve) => setTimeout(resolve));
  });

const press = (name: string, index = 0) =>
  settle(() => {
    const button = screen.getAllByRole("button", { name })[index];
    button.focus();
    fireEvent.click(button);
  });

const openPage = async () => {
  service.getAccounts.mockResolvedValueOnce([ADMIN, TARO]);
  await act(async () => {
    render(<AccountAdminPage />);
  });
};

const heading = (count: number) =>
  screen.getByRole("heading", { name: `登録済みアカウント（${count}件）` });

const controls = () => [
  // 編集の入力欄の送信ボタンも、書き込みの間は「更新中...」になる
  screen.getAllByRole("button", { name: /^(🔄 更新|更新中\.\.\.)$/ })[0],
  screen.getAllByRole("button", { name: "✏️" })[1],
  screen.getAllByRole("button", { name: "🗑️" })[1],
];

const expectControlsBlocked = async () => {
  const loads = service.getAccounts.mock.calls.length;
  const deletes = service.deleteAccountRecord.mock.calls.length;
  const forms = screen.queryAllByText(/アカウント編集:/).length;
  for (const control of controls()) {
    expect(control).toBeEnabled();
    expect(control).toHaveAttribute("aria-disabled", "true");
    await settle(() => fireEvent.click(control));
  }
  expect(service.getAccounts).toHaveBeenCalledTimes(loads);
  expect(service.deleteAccountRecord).toHaveBeenCalledTimes(deletes);
  expect(screen.queryAllByText(/アカウント編集:/)).toHaveLength(forms);
};

const expectControlsReady = () => {
  for (const control of controls()) {
    expect(control).toHaveAttribute("aria-disabled", "false");
  }
};

const expectRefreshing = (count: number) => {
  expect(heading(count)).toBeInTheDocument();
  expect(screen.queryByText("読み込み中...")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "更新中..." })).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("更新中...");
};

const submitEdit = async (name: string) => {
  fireEvent.change(screen.getByPlaceholderText("ユーザー名"), {
    target: { value: name },
  });
  const form = screen.getByPlaceholderText("ユーザー名").closest("form")!;
  await settle(() => fireEvent.submit(form));
};

describe("アカウント管理の一覧の読み直し", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest
      .mocked(useAuth)
      .mockReturnValue({ user: { uid: "admin" } } as ReturnType<
        typeof useAuth
      >);
    service.checkIsAdmin.mockResolvedValue(true);
    service.createAuthUser.mockResolvedValue({ uid: "hanako" } as Awaited<
      ReturnType<typeof accountService.createAuthUser>
    >);
    jest.spyOn(window, "confirm").mockReturnValue(true);
    jest.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it("「更新」の間も一覧を残し、終わると新しい内容になって、フォーカスは「更新」に残る", async () => {
    await openPage();
    const load = holdNextLoad();
    await press("🔄 更新");

    expectRefreshing(2);
    await expectControlsBlocked();

    await settle(() => load.resolve([ADMIN]));
    expect(heading(1)).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    expect(screen.getByRole("button", { name: "🔄 更新" })).toHaveFocus();
  });

  it("変更の書き込みと読み直しの間も、一覧を残して操作を止める", async () => {
    await openPage();
    await press("✏️", 1);
    const write = holdNextWrite("updateAccountRecord");
    const load = holdNextLoad();
    await submitEdit("次郎");

    expect(heading(2)).toBeInTheDocument();
    await expectControlsBlocked();

    await settle(() => write.resolve());
    expectRefreshing(2);
    await expectControlsBlocked();

    await settle(() => load.resolve([ADMIN, { ...TARO, displayName: "次郎" }]));
    expect(screen.getByRole("cell", { name: "次郎" })).toBeInTheDocument();
    expectControlsReady();
  });

  it("作成の書き込みと読み直しの間も、一覧を残して操作を止める", async () => {
    await openPage();
    await press("➕ 新規アカウント作成");
    fireEvent.change(screen.getByPlaceholderText("user@example.com"), {
      target: { value: "hanako@example.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("6文字以上"), {
      target: { value: "test-password" },
    });
    const write = holdNextWrite("createAccountRecord");
    const load = holdNextLoad();
    await press("作成");

    expect(heading(2)).toBeInTheDocument();
    await expectControlsBlocked();

    await settle(() => write.resolve());
    expectRefreshing(2);

    await settle(() =>
      load.resolve([ADMIN, TARO, createAccount("hanako", "花子")]),
    );
    expect(heading(3)).toBeInTheDocument();
    expectControlsReady();
  });

  it("削除の間も一覧を残し、行が消えたらフォーカスを見出しへ移す", async () => {
    await openPage();
    const write = holdNextWrite("deleteAccountRecord");
    const load = holdNextLoad();
    await press("🗑️", 1);

    expect(heading(2)).toBeInTheDocument();
    await expectControlsBlocked();
    expect(screen.getAllByRole("button", { name: "🗑️" })[1]).toHaveFocus();

    await settle(() => write.resolve());
    expectRefreshing(2);

    await settle(() => load.resolve([ADMIN]));
    expect(heading(1)).toHaveFocus();
  });

  it("削除の間に同じ行の「編集」へ移っていても、行が消えたら見出しへ移す", async () => {
    await openPage();
    const load = holdNextLoad();
    await press("🗑️", 1);
    screen.getAllByRole("button", { name: "✏️" })[1].focus();

    await settle(() => load.resolve([ADMIN]));
    expect(heading(1)).toHaveFocus();
  });

  it("削除の間にフォーカスが別の場所へ移っていたら、動かさない", async () => {
    await openPage();
    const load = holdNextLoad();
    await press("🗑️", 1);
    const createButton = screen.getByRole("button", {
      name: "➕ 新規アカウント作成",
    });
    createButton.focus();

    await settle(() => load.resolve([ADMIN]));
    expect(heading(1)).toBeInTheDocument();
    expect(createButton).toHaveFocus();
  });

  it("書き込みに失敗したら、一覧とエラーを出し、また操作できる", async () => {
    await openPage();
    service.deleteAccountRecord.mockRejectedValueOnce(new Error("failed"));
    await press("🗑️", 1);

    expect(heading(2)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "アカウントの削除に失敗しました",
    );
    expectControlsReady();
  });

  it("読み直しに失敗したら、前の一覧を残してエラーを出し、次に始めるときに消す", async () => {
    await openPage();
    service.getAccounts.mockRejectedValueOnce(new Error("failed"));
    await press("🔄 更新");

    expect(heading(2)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(LOAD_ERROR);
    expectControlsReady();

    const load = holdNextLoad();
    await press("🔄 更新");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await settle(() => load.resolve([ADMIN]));
    expect(heading(1)).toBeInTheDocument();
  });

  it.each(["成功", "失敗"])(
    "先に始めた「更新」が後から%sしても、変更の後に読んだ内容のまま変わらない",
    async (outcome) => {
      await openPage();
      await press("✏️", 1);
      const oldLoad = holdNextLoad();
      await press("🔄 更新");
      const newLoad = holdNextLoad();
      await submitEdit("次郎");

      await settle(() => {
        if (outcome === "成功") oldLoad.resolve([ADMIN, TARO]);
        else oldLoad.reject(new Error("failed"));
      });
      expectRefreshing(2);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();

      await settle(() =>
        newLoad.resolve([ADMIN, { ...TARO, displayName: "次郎" }]),
      );
      expect(screen.getByRole("cell", { name: "次郎" })).toBeInTheDocument();
      expectControlsReady();
    },
  );

  it.each(["成功", "失敗"])(
    "後の読み直しが先に終わった後で、古い「更新」が%sしても、新しい内容のまま変わらない",
    async (outcome) => {
      await openPage();
      await press("✏️", 1);
      const oldLoad = holdNextLoad();
      await press("🔄 更新");
      service.getAccounts.mockResolvedValueOnce([
        ADMIN,
        { ...TARO, displayName: "次郎" },
      ]);
      await submitEdit("次郎");
      expectControlsReady();

      await settle(() => {
        if (outcome === "成功") oldLoad.resolve([ADMIN, TARO]);
        else oldLoad.reject(new Error("failed"));
      });
      expect(screen.getByRole("cell", { name: "次郎" })).toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expectControlsReady();
    },
  );

  it("最初の取得の間と、最初の取得に失敗した後の「更新」の間は、画面全体を読み込み中にする", async () => {
    const first = holdNextLoad();
    await act(async () => {
      render(<AccountAdminPage />);
    });
    expect(screen.getByText("読み込み中...")).toBeInTheDocument();

    await settle(() => first.reject(new Error("failed")));
    expect(screen.getByRole("alert")).toHaveTextContent(LOAD_ERROR);

    const second = holdNextLoad();
    await press("🔄 更新");
    expect(screen.getByText("読み込み中...")).toBeInTheDocument();
    expect(
      screen.queryByText("アカウントが登録されていません"),
    ).not.toBeInTheDocument();

    await settle(() => second.resolve([ADMIN, TARO]));
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(
      2,
    );
  });
});
