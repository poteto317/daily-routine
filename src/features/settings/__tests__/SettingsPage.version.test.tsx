import { fireEvent, render, screen, within } from "@testing-library/react";
import { AppUpdateProvider } from "@/features/app-update";
import { setupSettingsPageMocks } from "./SettingsPage.test.utils";
import { SettingsPage } from "../SettingsPage";

const current = "31c7654c-8549-4210-aa89-39a04bfb7818";
const originalFetch = global.fetch;
const fetchVersion = jest.fn();
const response = (version: string) => ({
  ok: true,
  json: async () => ({ version }),
});

const renderPage = (open = true) => (
  <AppUpdateProvider currentVersion={current}>
    {open && <SettingsPage />}
  </AppUpdateProvider>
);

const versionSection = () =>
  within(screen.getByRole("region", { name: "現在のバージョン" }));

describe("設定のバージョン表示", () => {
  setupSettingsPageMocks();

  beforeEach(() => {
    global.fetch = fetchVersion
      .mockReset()
      .mockResolvedValue(response(current));
  });
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("設定に移るたびに確認し、公開版が変わっても表示中の ID を保つ", async () => {
    const { rerender } = render(renderPage());
    const section = versionSection();
    expect(section.getByText(current)).toBeVisible();
    expect(await section.findByText("最新版です")).toBeVisible();
    expect(fetchVersion).toHaveBeenCalledTimes(1);
    rerender(renderPage(false));
    fetchVersion.mockResolvedValue(
      response("31c7654c-8549-4210-aa89-39a04bfb7819"),
    );
    rerender(renderPage());
    expect(
      await versionSection().findByText("新しいバージョンがあります"),
    ).toBeVisible();
    expect(versionSection().getByText(current)).toBeVisible();
    expect(fetchVersion).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: "あとで" }));
    expect(
      screen.queryByRole("button", { name: "更新" }),
    ).not.toBeInTheDocument();
    expect(versionSection().getByRole("status")).toHaveTextContent(
      "新しいバージョンがあります",
    );
    fireEvent.click(
      versionSection().getByRole("button", { name: "更新を確認" }),
    );
    expect(await screen.findByRole("button", { name: "更新" })).toBeVisible();
  });

  it("確認中は連打できず、失敗後も入力を保持して再確認できる", async () => {
    render(renderPage());
    const section = versionSection();
    await section.findByText("最新版です");
    const status = section.getByRole("status");
    const button = section.getByRole("button", { name: "更新を確認" });
    const input = screen.getByRole("spinbutton", {
      name: "デフォルト所要時間（分）",
    });
    fireEvent.change(input, { target: { value: "" } });
    let fail!: () => void;
    fetchVersion.mockReturnValueOnce(
      new Promise((resolve) => {
        fail = () => resolve({ ok: false });
      }),
    );
    fireEvent.click(button);
    expect(status).toHaveTextContent("確認中");
    expect(button).toBeDisabled();
    fireEvent.click(button);
    fail();
    await section.findByText(/確認できませんでした/);
    expect(fetchVersion).toHaveBeenCalledTimes(2);
    expect(status).not.toHaveTextContent("最新版です");
    expect(button).toBeEnabled();
    fireEvent.click(button);
    await section.findByText("最新版です");
    expect(fetchVersion).toHaveBeenCalledTimes(3);
    expect(input).toBeInTheDocument();
    expect(input).toHaveValue(null);
  });
});
