import { type User } from "firebase/auth";

export interface AuthContextType {
  user: User | null;
  /** 起動時の照会が終わるまで true */
  loading: boolean;
  /** 照会が終わるまでの間だけ、前回ログインしていたユーザーの uid */
  provisionalUid: string | null;
  isAdmin: boolean;
  isAdminLoading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  signInAnonymous: () => Promise<void>;
  signInAsTestUser: () => Promise<void>;
}
