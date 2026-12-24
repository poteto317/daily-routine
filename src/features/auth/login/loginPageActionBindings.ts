import { pickFields } from "@/lib/pickFields";
import type { Dispatch, SetStateAction } from "react";

type LoginPageActionBindingsArgs = {
  email: string;
  isSignUp: boolean;
  password: string;
  setIsSignUp: Dispatch<SetStateAction<boolean>>;
};

export const createLoginPageActionBindings = (
  args: LoginPageActionBindingsArgs,
) => pickFields(args, "email", "isSignUp", "password", "setIsSignUp");
