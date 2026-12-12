"use client";

import { Fragment, type ComponentType, type ReactNode } from "react";
import { FullScreenLoading } from "./FullScreenLoading";
import texts from "./locales/ja.json";

type AuthGuardUser = {
  uid: string;
};

type AuthGuardProps = {
  children: ReactNode;
  user: AuthGuardUser | null;
  loading: boolean;
  LoginPage: ComponentType;
};

/**
 * 認証保護コンポーネント
 * ユーザーの認証状態を確認し、未認証の場合はログインページを表示する
 * ログイン済みの場合は子要素（保護されたコンテンツ）を表示する
 * ページの読み込み中はローディング画面を表示する
 * @component
 * @param {Object} props - コンポーネントのプロパティ
 * @param {React.ReactNode} props.children - 保護されたコンテンツ（ログイン後に表示される）
 * @returns {JSX.Element} 認証状態に応じたコンポーネント
 * @example
 * <AuthGuard user={user} loading={loading} LoginPage={LoginPage}>
 *   <ProtectedPage />
 * </AuthGuard>
 */
export const AuthGuard = ({
  children,
  user,
  loading,
  LoginPage,
}: AuthGuardProps) => {
  if (loading) return <FullScreenLoading message={texts.authGuard.loading} />;

  if (!user) return <LoginPage />;

  return <Fragment key={user.uid}>{children}</Fragment>;
};
