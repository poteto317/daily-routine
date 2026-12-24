import { useRef, type KeyboardEvent } from "react";
import { isImeComposingKeyDown } from "@/lib/isImeComposingKeyDown";

export const useCategoryNameInput = (
  onCommit: () => void,
  onCancel: () => void,
) => {
  const suppressNextBlurCommitRef = useRef(false);
  const onBlur = () => {
    if (suppressNextBlurCommitRef.current) {
      suppressNextBlurCommitRef.current = false;
      return;
    }
    onCommit();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" && !isImeComposingKeyDown(event)) {
      suppressNextBlurCommitRef.current = true;
      onCommit();
    } else if (event.key === "Escape") {
      suppressNextBlurCommitRef.current = true;
      onCancel();
    }
  };
  return { onBlur, onKeyDown };
};
