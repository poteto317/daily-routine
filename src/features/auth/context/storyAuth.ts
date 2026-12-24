import { fn } from "storybook/test";
import type { User } from "firebase/auth";
import type { AuthContextType } from "./types";

export const createStoryAuth = (
  email = "user@example.com",
): AuthContextType => ({
  user: { isAnonymous: false, email } as User,
  loading: false,
  provisionalUid: null,
  isAdmin: false,
  isAdminLoading: false,
  signIn: fn(),
  signUp: fn(),
  signOut: fn(),
  signInAnonymous: fn(),
  signInAsTestUser: fn(),
});
