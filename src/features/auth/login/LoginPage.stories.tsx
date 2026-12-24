import { createStoryAuth } from "@/features/auth/context/storyAuth";
import type { Decorator, Meta, StoryObj } from "@storybook/nextjs-vite";
import { LoginPage } from "./LoginPage";
import { AuthContext } from "@/features/auth/context/AuthContextInstance";

// LoginPage は useLoginActionHandlers() → useAuth() を呼び出すため AuthContext.Provider が必要。
// Storybook 環境では isFirebaseConfigured = false かつ isLocalAuthEnabled = false のため
// authUnavailable バナー（Firebase 設定が必要）が表示される。

const mockAuthValue = createStoryAuth();

const withAuthContext: Decorator = (Story) => (
  <AuthContext.Provider value={mockAuthValue}>
    <Story />
  </AuthContext.Provider>
);

const meta = {
  title: "Features/Auth/LoginPage",
  component: LoginPage,
  parameters: { layout: "fullscreen" },
  decorators: [withAuthContext],
} satisfies Meta<typeof LoginPage>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
