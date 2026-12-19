import { getAuth } from "firebase-admin/auth";
import { ApiError } from "./errors";

/** 停止を次のリクエストから反映するため、認証結果はキャッシュしない。 */
export const isAccountActive = async (uid: string): Promise<boolean> => {
  try {
    const user = await getAuth().getUser(uid);
    return user.disabled === false;
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "auth/user-not-found"
    ) {
      return false;
    }
    throw new ApiError(
      503,
      "auth_unavailable",
      "現在アカウントを確認できません",
    );
  }
};
