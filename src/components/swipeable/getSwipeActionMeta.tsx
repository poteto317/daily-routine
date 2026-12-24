import { ItemActionIcon } from "@/components/ItemActionIcon";
import { type ReactNode } from "react";

export type SwipeActionType = "delete" | "edit" | "indent";

type SwipeActionMeta = {
  actionColor: string;
  actionIcon: ReactNode;
};

export const getSwipeActionMeta = (
  swipeActionType: SwipeActionType,
): SwipeActionMeta => {
  if (swipeActionType === "delete") {
    return {
      actionColor: "bg-red-500",
      actionIcon: <ItemActionIcon action="delete" large />,
    };
  }

  if (swipeActionType === "indent") {
    return {
      actionColor: "bg-teal-500",
      actionIcon: <ItemActionIcon action="indent" large />,
    };
  }

  return {
    actionColor: "bg-blue-500",
    actionIcon: <ItemActionIcon action="edit" large />,
  };
};
