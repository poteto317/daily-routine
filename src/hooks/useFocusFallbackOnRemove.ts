import { useLayoutEffect, type RefObject } from "react";

const moveFocusIfInside = (
  element: HTMLElement | null,
  fallbackRef: RefObject<HTMLElement | null>,
): void => {
  if (element?.contains(document.activeElement)) fallbackRef.current?.focus();
};

/**
 * 要素が画面から消えるとき、その中にフォーカスがあれば fallbackRef の要素へ移す。
 * 消える要素を常に描く部品から呼ぶ（ref の要素は途中で差し替えない）。後始末は要素が DOM から外れる前に動くので、
 * フォーカスがまだ中にあるかが分かる。
 */
export const useFocusFallbackOnRemove = (
  ref: RefObject<HTMLElement | null>,
  fallbackRef: RefObject<HTMLElement | null>,
): void => {
  useLayoutEffect(() => {
    const element = ref.current;
    // 移す先が親だと、最初の描画ではまだ ref に入っていないので、消えるときに読む
    return () => moveFocusIfInside(element, fallbackRef);
  }, [ref, fallbackRef]);
};
