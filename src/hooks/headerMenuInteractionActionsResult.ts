import { pickFields } from "@/lib/pickFields";
import type { PageType } from "@/types/pageType";

export type HeaderMenuActions = {
  closeMenu: () => void;
  handleMenuToggleClick: () => void;
  handleNavigateClick: (page: PageType) => void;
  handleLogoutClick: () => void;
  handleMenuItemKeyDown: (
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => void;
  handleMenuKeyDown: (event: React.KeyboardEvent<HTMLElement>) => void;
};

export const headerMenuActionKeys = [
  "closeMenu",
  "handleMenuToggleClick",
  "handleNavigateClick",
  "handleLogoutClick",
  "handleMenuItemKeyDown",
  "handleMenuKeyDown",
] as const;
export const createHeaderMenuInteractionActionsResult = (
  args: HeaderMenuActions,
) => pickFields(args, ...headerMenuActionKeys);
