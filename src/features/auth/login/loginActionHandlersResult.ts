import { pickFields } from "@/lib/pickFields";
type LoginActionHandlersResultArgs = {
  handleAnonymousLogin: () => Promise<void>;
  handleSubmit: (event: React.FormEvent) => Promise<void>;
  handleTestLogin: () => Promise<void>;
  toggleMode: () => void;
};

export const createLoginActionHandlersResult = (
  args: LoginActionHandlersResultArgs,
) =>
  pickFields(
    args,
    "handleAnonymousLogin",
    "handleSubmit",
    "handleTestLogin",
    "toggleMode",
  );
