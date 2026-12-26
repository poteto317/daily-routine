"use client";

import texts from "./locales/ja.json";
import { ACTION_MENU_DISABLED_BUTTON_CLASS } from "./todoItemActionMenuButtonClassName";

type Props = {
  disabled: boolean;
  onClick: () => void;
};

/** アクションメニュー内の「下に追加」ボタン */
export const TodoItemActionMenuInsertButton = ({
  disabled,
  onClick,
}: Props) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={ACTION_MENU_DISABLED_BUTTON_CLASS}
  >
    ＋↓ {texts.list.insertAfterLabel}
  </button>
);
