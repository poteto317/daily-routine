export const focusMenuItem = (
  menuItems: Array<HTMLButtonElement | null>,
  nextIndex: number,
) => {
  // 押せなくなるのは末尾のログアウトだけなので、除いてもほかの項目の番号はずれない
  const availableItems = menuItems.filter(
    (element): element is HTMLButtonElement =>
      element !== null && !element.disabled,
  );

  if (availableItems.length === 0) return;

  const normalizedIndex =
    (nextIndex + availableItems.length) % availableItems.length;
  availableItems[normalizedIndex]?.focus();
};
