import type { MenuItem } from "@/config";
import type { PageType } from "@/types/pageType";

export type HeaderMenuItem = Omit<MenuItem, "route"> & {
  route: PageType;
  onBeforeNavigate?: () => void;
  isActive?: boolean;
};
