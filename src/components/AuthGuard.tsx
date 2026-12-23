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
  /** 照会が終わる前に表示してよいユーザーの uid。無ければ照会を待つ */
  provisionalUid: string | null;
  LoginPage: ComponentType;
};

/**
 * 認証保護コンポーネント
 * ユーザーの認証状態を確認し、未認証の場合はログインページを表示する
 * ログイン済みの場合は子要素（保護されたコンテンツ）を表示する
 * 照会中はローディング画面を表示する。前回ログインしていたユーザーが分かるときは子要素を先に表示する
 * @component
 * @param {Object} props - コンポーネントのプロパティ
 * @param {React.ReactNode} props.children - 保護されたコンテンツ（ログイン後に表示される）
 * @returns {JSX.Element} 認証状態に応じたコンポーネント
 * @example
 * <AuthGuard user={user} loading={loading} provisionalUid={provisionalUid} LoginPage={LoginPage}>
 *   <ProtectedPage />
 * </AuthGuard>
 */
export const AuthGuard = ({
  children,
  user,
  loading,
  provisionalUid,
  LoginPage,
}: AuthGuardProps) => {
  // key が同じなら、照会が終わっても表示中の画面の状態を保つ
  const uid = user?.uid ?? provisionalUid;
  if (uid) return <Fragment key={uid}>{children}</Fragment>;

  if (loading) return <FullScreenLoading message={texts.authGuard.loading} />;

  return <LoginPage />;
};
