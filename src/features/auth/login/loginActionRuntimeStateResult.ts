import { pickFields } from "@/lib/pickFields";
import type { Dispatch, SetStateAction } from "react";

type CreateLoginActionRuntimeStateResultArgs = {
  error: string | null;
  loading: boolean;
  setError: Dispatch<SetStateAction<string | null>>;
  setLoading: Dispatch<SetStateAction<boolean>>;
};

export const createLoginActionRuntimeStateResult = (
  args: CreateLoginActionRuntimeStateResultArgs,
) => pickFields(args, "error", "loading", "setError", "setLoading");
