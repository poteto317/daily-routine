import { act, render, screen } from "@testing-library/react";
import { FeaturePage } from "../FeaturePage";
import { PageContentLoading } from "../PageContentLoading";
import {
  clearLoadedPagesForTest,
  loadPage,
  PAGE_LOADERS,
} from "../pageLoaders";

const Settings = () => <p>設定の画面</p>;
const Calendar = () => <p>カレンダーの画面</p>;

afterEach(() => {
  jest.restoreAllMocks();
  clearLoadedPagesForTest();
});

jest.mock("../PageContentLoading", () => ({
  PageContentLoading: jest.fn(
    jest.requireActual("../PageContentLoading").PageContentLoading,
  ),
}));

describe("FeaturePage", () => {
  it("コードが届くまで読み込み中と出し、届いたら画面を出す", async () => {
    jest.spyOn(PAGE_LOADERS, "settings").mockResolvedValue(Settings);
    render(<FeaturePage page="settings" />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "画面を読み込んでいます...",
    );
    expect(await screen.findByText("設定の画面")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("読み込みが済んでいれば、最初の描画で画面を出し、読み込み直さない", async () => {
    const load = jest
      .spyOn(PAGE_LOADERS, "settings")
      .mockResolvedValue(Settings);
    await loadPage("settings");
    jest.mocked(PageContentLoading).mockClear();
    render(<FeaturePage page="settings" />);
    expect(screen.getByText("設定の画面")).toBeInTheDocument();
    expect(PageContentLoading).not.toHaveBeenCalled();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("読み込み中に画面が替わったら、前の画面の結果を捨てる", async () => {
    let finishSettings: (page: typeof Settings) => void = () => {};
    jest.spyOn(PAGE_LOADERS, "settings").mockReturnValue(
      new Promise((resolve) => {
        finishSettings = resolve;
      }),
    );
    let finishCalendar: (page: typeof Calendar) => void = () => {};
    jest.spyOn(PAGE_LOADERS, "calendar").mockReturnValue(
      new Promise((resolve) => {
        finishCalendar = resolve;
      }),
    );
    const { rerender } = render(<FeaturePage page="settings" />);
    rerender(<FeaturePage page="calendar" />);
    await act(async () => finishSettings(Settings));
    expect(screen.queryByText("設定の画面")).not.toBeInTheDocument();
    await act(async () => finishCalendar(Calendar));
    expect(screen.getByText("カレンダーの画面")).toBeInTheDocument();
  });
});
