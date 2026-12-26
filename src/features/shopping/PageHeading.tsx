import { useEffect, useRef, type ReactNode } from "react";
import { ShopIcon } from "./ShopIcon";
import texts from "./locales/ja.json";

export function PageHeading({
  title,
  showBasket = false,
  onBack,
  children,
}: {
  title: string;
  showBasket?: boolean;
  onBack?: () => void;
  children?: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const node = heading.current;
    node?.focus({ preventScroll: true });
    node?.scrollIntoView?.({ block: "start" });
  }, []);
  return (
    <header className="mb-5">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="mb-2 flex min-h-10 items-center gap-1 text-sm font-semibold text-teal-800 dark:text-teal-200"
        >
          <ShopIcon name="back" />
          {texts.common.back}
        </button>
      )}
      <div className="flex items-center justify-between gap-3">
        <h2
          tabIndex={-1}
          ref={heading}
          className="flex min-w-0 scroll-mt-32 items-center gap-2.5 text-xl font-bold tracking-tight wrap-anywhere outline-none sm:text-2xl"
        >
          {showBasket && (
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-800 dark:bg-teal-900 dark:text-teal-200">
              <ShopIcon name="basket" className="size-6" />
            </span>
          )}
          {title}
        </h2>
        {children}
      </div>
    </header>
  );
}
