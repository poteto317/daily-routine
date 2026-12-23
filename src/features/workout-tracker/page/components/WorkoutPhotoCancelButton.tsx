import { useRef, type RefObject } from "react";
import { useFocusFallbackOnRemove } from "@/hooks/useFocusFallbackOnRemove";
import texts from "../../locales/ja.json";

type WorkoutPhotoCancelButtonProps = {
  onCancelAction: () => void;
  /** 判定が終わってボタンが消えるとき、フォーカスを移す先 */
  focusFallbackRef: RefObject<HTMLElement | null>;
};

/** 写真の判定中だけ出す「中止」ボタン */
export const WorkoutPhotoCancelButton = ({
  onCancelAction,
  focusFallbackRef,
}: WorkoutPhotoCancelButtonProps) => {
  const buttonRef = useRef<HTMLButtonElement>(null);
  useFocusFallbackOnRemove(buttonRef, focusFallbackRef);

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onCancelAction}
      className="h-9 shrink-0 px-4 rounded-lg text-sm font-medium border border-gray-400 text-gray-700 bg-white hover:bg-gray-100"
    >
      {texts.photo.cancel}
    </button>
  );
};
