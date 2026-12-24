import { pickFields } from "@/lib/pickFields";
type CreateAuthActionsResultArgs = {
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  signInAnonymous: () => Promise<void>;
  signInAsTestUser: () => Promise<void>;
};

export const createAuthActionsResult = (args: CreateAuthActionsResultArgs) =>
  pickFields(
    args,
    "signIn",
    "signUp",
    "signOut",
    "signInAnonymous",
    "signInAsTestUser",
  );
