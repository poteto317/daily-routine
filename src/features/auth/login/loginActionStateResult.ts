import { pickFields } from "@/lib/pickFields";
type CreateLoginActionStateResultArgs = {
  error: string | null;
  loading: boolean;
  handleAnonymousLogin: () => Promise<void>;
  handleSubmit: (event: React.FormEvent) => Promise<void>;
  handleTestLogin: () => Promise<void>;
  toggleMode: () => void;
};

export const createLoginActionStateResult = (
  args: CreateLoginActionStateResultArgs,
) =>
  pickFields(
    args,
    "error",
    "loading",
    "handleAnonymousLogin",
    "handleSubmit",
    "handleTestLogin",
    "toggleMode",
  );
