import { useState } from "react";
import { render, screen } from "@testing-library/react";
import { AuthGuard } from "../AuthGuard";
import texts from "../locales/ja.json";

const LoginPage = () => <div data-testid="login-page">ログインページ</div>;

describe("AuthGuard", () => {
  it("読み込み中はフルスクリーンローディング画面を表示する", () => {
    render(
      <AuthGuard
        user={null}
        loading
        provisionalUid={null}
        LoginPage={LoginPage}
      >
        <div>保護コンテンツ</div>
      </AuthGuard>,
    );

    expect(screen.getByText(texts.authGuard.loading)).toBeInTheDocument();
    expect(screen.queryByText("保護コンテンツ")).not.toBeInTheDocument();
  });

  it("未認証の場合はログインページを表示する", () => {
    render(
      <AuthGuard
        user={null}
        loading={false}
        provisionalUid={null}
        LoginPage={LoginPage}
      >
        <div>保護コンテンツ</div>
      </AuthGuard>,
    );

    expect(screen.getByTestId("login-page")).toBeInTheDocument();
    expect(screen.queryByText("保護コンテンツ")).not.toBeInTheDocument();
  });

  it("認証済みの場合は保護されたコンテンツを表示する", () => {
    render(
      <AuthGuard
        user={{ uid: "user-123" }}
        loading={false}
        provisionalUid={null}
        LoginPage={LoginPage}
      >
        <div>保護コンテンツ</div>
      </AuthGuard>,
    );

    expect(screen.getByText("保護コンテンツ")).toBeInTheDocument();
    expect(screen.queryByTestId("login-page")).not.toBeInTheDocument();
  });

  it("UID 切り替え時に保護された画面の状態を作り直す", () => {
    let mounts = 0;
    const Protected = () => {
      const [value] = useState(() => ++mounts);
      return <span>{value}</span>;
    };
    const view = render(
      <AuthGuard
        user={{ uid: "a" }}
        loading={false}
        provisionalUid={null}
        LoginPage={LoginPage}
      >
        <Protected />
      </AuthGuard>,
    );
    expect(screen.getByText("1")).toBeInTheDocument();

    view.rerender(
      <AuthGuard
        user={{ uid: "b" }}
        loading={false}
        provisionalUid={null}
        LoginPage={LoginPage}
      >
        <Protected />
      </AuthGuard>,
    );
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("照会中でも、前回ログインしていたユーザーが分かれば子要素を表示する", () => {
    render(
      <AuthGuard user={null} loading provisionalUid="a" LoginPage={LoginPage}>
        <div>保護コンテンツ</div>
      </AuthGuard>,
    );
    expect(screen.getByText("保護コンテンツ")).toBeInTheDocument();
    expect(screen.queryByText(texts.authGuard.loading)).not.toBeInTheDocument();
  });
});
