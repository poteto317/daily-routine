import type { HeaderMenuDataDeps } from "@/hooks/headerMenuDataDeps";
import type { HeaderMenuItem } from "@/hooks/headerMenuItemTypes";
import { getHeaderMenuItemData } from "@/hooks/headerMenuItemData";
import { createHeaderMenuItems } from "@/hooks/headerMenuItemsBuilder";

export type { HeaderMenuItem } from "@/hooks/headerMenuItemTypes";

export type UseHeaderMenuItemsResult = HeaderMenuItem[];

export const useHeaderMenuItems = (
  isMenuOpen: boolean,
  isAdmin: boolean,
  deps: HeaderMenuDataDeps,
): UseHeaderMenuItemsResult => {
  const menuData = getHeaderMenuItemData(isMenuOpen, deps);
  return createHeaderMenuItems({
    isAdmin,
    isMenuOpen,
    menuData,
  });
};
