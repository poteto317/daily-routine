import { render, screen } from "@testing-library/react";
import { useRef, type RefObject } from "react";
import { useFocusFallbackOnRemove } from "../useFocusFallbackOnRemove";

const Removable = ({
  fallbackRef,
}: {
  fallbackRef: RefObject<HTMLElement | null>;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  useFocusFallbackOnRemove(ref, fallbackRef);
  return (
    <div ref={ref}>
      <button type="button">中</button>
    </div>
  );
};

const Page = ({ isShown }: { isShown: boolean }) => {
  const mainRef = useRef<HTMLElement>(null);
  return (
    <main ref={mainRef} tabIndex={-1}>
      <button type="button">外</button>
      {isShown && <Removable fallbackRef={mainRef} />}
    </main>
  );
};

it("消える要素の中にフォーカスがあれば、移す先へ移す", () => {
  const view = render(<Page isShown />);
  screen.getByRole("button", { name: "中" }).focus();

  view.rerender(<Page isShown={false} />);

  expect(screen.getByRole("main")).toHaveFocus();
});

it("ほかの場所にあるフォーカスは動かさない", () => {
  const view = render(<Page isShown />);
  screen.getByRole("button", { name: "外" }).focus();

  view.rerender(<Page isShown={false} />);

  expect(screen.getByRole("button", { name: "外" })).toHaveFocus();
});
