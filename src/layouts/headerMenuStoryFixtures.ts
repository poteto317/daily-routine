import type { HeaderMenuItem } from "@/hooks/useHeaderMenuItems";

export const createStoryMenuItems = (): HeaderMenuItem[] => [
  { id: "home", label: "ホーム", icon: "🏠", route: "home" },
  { id: "budget", label: "予算", icon: "💰", route: "budget" },
  { id: "calendar", label: "カレンダー", icon: "📅", route: "calendar" },
  { id: "settings", label: "設定", icon: "⚙️", route: "settings" },
];
