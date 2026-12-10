/** Admin Auth の getUser に必要な最小形（テスト差し替え用）。 */
export type AuthUserLookup = {
  getUser(uid: string): Promise<{
    email?: string | null;
    providerData: ReadonlyArray<{ providerId: string }>;
  }>;
};

export type BugReportOwnerAccess = "allowed" | "anonymous_not_allowed";

export const ANONYMOUS_OWNER_ERROR_CODE = "anonymous_not_allowed";

/** claim 前に報告へ書く拒否フィールド（updatedAt は呼び出し側で付与） */
export const anonymousOwnerRejectionFields = (): {
  status: "error";
  errorCode: typeof ANONYMOUS_OWNER_ERROR_CODE;
} => ({
  status: "error",
  errorCode: ANONYMOUS_OWNER_ERROR_CODE,
});

/** Callable の ID トークン向け。sign_in_provider が anonymous なら真。 */
export const isAnonymousSignInProvider = (
  signInProvider: string | undefined,
): boolean => signInProvider === "anonymous";

/**
 * 報告の持ち主が匿名相当か、または Auth で確認できないかを判定する。
 * providerData が空かつ email が無い → 匿名。
 * getUser 失敗・ユーザー未存在 → fail-closed で anonymous_not_allowed（設計どおり。枠を消費しない）。
 */
export const resolveBugReportOwnerAccess = async (
  uid: string,
  auth: AuthUserLookup,
): Promise<BugReportOwnerAccess> => {
  try {
    const user = await auth.getUser(uid);
    const hasEmail = typeof user.email === "string" && user.email.length > 0;
    const isAnonymous = user.providerData.length === 0 && !hasEmail;
    return isAnonymous ? "anonymous_not_allowed" : "allowed";
  } catch {
    return "anonymous_not_allowed";
  }
};
