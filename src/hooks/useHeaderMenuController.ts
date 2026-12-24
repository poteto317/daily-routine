import { useHeaderMenuState } from "@/hooks/useHeaderMenuState";
import type { HeaderMenuDataDeps } from "@/hooks/headerMenuDataDeps";
import type { PageType } from "@/types/pageType";
import { createHeaderMenuControllerResult } from "@/hooks/headerMenuControllerResult";
import { useHeaderMenuControllerActions } from "@/hooks/useHeaderMenuControllerActions";
import { useHeaderMenuNavigationAction } from "@/hooks/useHeaderMenuNavigationAction";

type UseHeaderMenuControllerParams = {
  onNavigateAction: (page: PageType) => void;
  isAdmin: boolean;
  signOut: () => Promise<void>;
  menuDataDeps: HeaderMenuDataDeps;
};

export const useHeaderMenuController = ({
  onNavigateAction: onNavigateRootAction,
  isAdmin,
  signOut,
  menuDataDeps,
}: UseHeaderMenuControllerParams) => {
  const { closeMenu, isMenuOpen, setIsMenuOpenAction } = useHeaderMenuState();
  const onNavigateAction = useHeaderMenuNavigationAction(
    onNavigateRootAction,
    closeMenu,
  );
  const { filteredMenuItems, onLogoutAction } = useHeaderMenuControllerActions(
    isMenuOpen,
    isAdmin,
    signOut,
    closeMenu,
    menuDataDeps,
  );

  return createHeaderMenuControllerResult({
    isMenuOpen,
    setIsMenuOpenAction,
    filteredMenuItems,
    onNavigateAction,
    onLogoutAction,
  });
};
