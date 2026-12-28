import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import version from "../../../../../public/android-version.json";
import { AndroidGuide } from "../AndroidGuide";

describe("Android 版の使い方", () => {
  it("公開情報を版番号とバージョン名に限定し、案内にも同じ版を表示する", () => {
    expect(version).toStrictEqual({
      versionCode: expect.any(Number),
      versionName: expect.stringMatching(/^\d+\.\d+\.\d+$/),
    });
    expect(Number.isSafeInteger(version.versionCode)).toBe(true);
    expect(version.versionCode).toBeGreaterThan(0);
    render(<AndroidGuide />);
    expect(screen.getByText(`v${version.versionName}`)).toBeVisible();
  });

  it("案内を開閉でき、Web 版との併用方法を機種名や配布リンクなしで示す", async () => {
    const user = userEvent.setup();
    render(<AndroidGuide />);
    const title = screen.getByText("Android 版の使い方");
    const intro = screen.getByText(/Android 端末/);
    expect(intro).not.toBeVisible();
    await user.click(title);
    expect(intro).toBeVisible();
    expect(screen.queryByText(/Pixel/)).not.toBeInTheDocument();
    expect(intro).toHaveTextContent(/Web 版とは別のアプリ/);
    expect(intro).toHaveTextContent(/PWA.*削除する必要はありません/);
    expect(screen.getByText(/APK.*配布していません/)).toBeVisible();
    expect(
      screen.queryByRole("link", { hidden: true }),
    ).not.toBeInTheDocument();
    await user.click(title);
    expect(intro).not.toBeVisible();
  });

  it("ログイン方法、記録の同期方向、競合時の上書きに注意を促す", async () => {
    const user = userEvent.setup();
    render(<AndroidGuide />);
    await user.click(screen.getByText("Android 版の使い方"));
    expect(screen.getByText(/メールアドレスとパスワード/)).toBeVisible();
    expect(screen.getByText(/匿名ログイン.*共有できません/)).toBeVisible();
    expect(screen.getByText(/同じアカウント/)).toBeVisible();
    expect(screen.getByText(/初回.*自動.*最新に同期/)).toBeVisible();
    expect(
      screen.getByText(/Web 版.*アップロード.*Android 版.*ダウンロード/),
    ).toBeVisible();
    expect(
      screen.getByText(
        /アップロードはクラウド.*ダウンロードは端末.*上書き.*キャンセル/,
      ),
    ).toBeVisible();
  });

  it("端末の通知許可と、Android 版の更新確認・上書き手順を示す", async () => {
    const user = userEvent.setup();
    render(<AndroidGuide />);
    await user.click(screen.getByText("Android 版の使い方"));
    expect(screen.getByText(/通知を許可/)).toBeVisible();
    expect(
      screen.getByText(/Android 版の「設定」.*現在のバージョン.*更新を確認/),
    ).toBeVisible();
    expect(screen.getByText(/同じ署名の APK.*上書き/)).toBeVisible();
  });
});
