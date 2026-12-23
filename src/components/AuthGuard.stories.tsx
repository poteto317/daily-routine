import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { AuthGuard } from "./AuthGuard";

const LoginPage = () => <p>ログインページ</p>;

const meta = {
  title: "Components/AuthGuard",
  component: AuthGuard,
  parameters: { layout: "fullscreen" },
  args: {
    LoginPage,
    children: <p>Protected content</p>,
  },
} satisfies Meta<typeof AuthGuard>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 認証状態確認中: FullScreenLoading が表示される */
export const Loading: Story = {
  args: { user: null, loading: true, provisionalUid: null },
};

/** 確認中でも、前回ログインしていたユーザーが分かれば children を先に表示する */
export const LoadingWithLastUser: Story = {
  args: { user: null, loading: true, provisionalUid: "user-1" },
};

/** 未認証: LoginPage が表示される */
export const Unauthenticated: Story = {
  args: { user: null, loading: false, provisionalUid: null },
};

/** 認証済み: children がそのまま表示される */
export const Authenticated: Story = {
  args: {
    user: { uid: "user-1" },
    loading: false,
    provisionalUid: null,
    children: (
      <div className="p-8 text-gray-800 dark:text-gray-100">
        <p className="text-lg font-semibold">🔓 認証済みコンテンツ</p>
        <p className="text-sm mt-2 text-gray-500">
          ログイン済みユーザーのみに表示されます。
        </p>
      </div>
    ),
  },
};
