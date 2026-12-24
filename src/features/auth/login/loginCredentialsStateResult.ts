import { pickFields } from "@/lib/pickFields";
import type { Dispatch, SetStateAction } from "react";

type CreateLoginCredentialsStateResultArgs = {
  email: string;
  password: string;
  setEmail: Dispatch<SetStateAction<string>>;
  setPassword: Dispatch<SetStateAction<string>>;
};

export const createLoginCredentialsStateResult = (
  args: CreateLoginCredentialsStateResultArgs,
) => pickFields(args, "email", "password", "setEmail", "setPassword");
