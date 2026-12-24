import { pickFields } from "@/lib/pickFields";
import {
  headerMenuActionKeys,
  type HeaderMenuActions,
} from "./headerMenuInteractionActionsResult";

type CreateHeaderMenuInteractionResultArgs = HeaderMenuActions & {
  menuButtonRef: React.RefObject<HTMLButtonElement | null>;
  setMenuItemRef: (index: number, element: HTMLButtonElement | null) => void;
};

export const createHeaderMenuInteractionResult = (
  args: CreateHeaderMenuInteractionResultArgs,
) =>
  pickFields(args, "menuButtonRef", "setMenuItemRef", ...headerMenuActionKeys);
