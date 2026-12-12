import type { HeaderMenuDataDeps } from "@/hooks/headerMenuDataDeps";
import { useBodyScrollLock } from "@/hooks/useBodyScrollLock";
import { createHeaderMenuControllerActionsResult } from "@/hooks/headerMenuControllerActionsResult";
import { useHeaderMenuActionBindings } from "@/hooks/useHeaderMenuActionBindings";

export const useHeaderMenuControllerActions = (
  isMenuOpen: boolean,
  isAdmin: boolean,
  signOut: () => Promise<void>,
  closeMenu: () => void,
  deps: HeaderMenuDataDeps,
) => {
  const { filteredMenuItems, onLogoutAction } = useHeaderMenuActionBindings(
    isMenuOpen,
    isAdmin,
    signOut,
    closeMenu,
    deps,
  );

  useBodyScrollLock(isMenuOpen);

  return createHeaderMenuControllerActionsResult({
    filteredMenuItems,
    onLogoutAction,
  });
};
