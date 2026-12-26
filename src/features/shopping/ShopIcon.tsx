const paths = {
  basket: "m3 9 3 11h12l3-11M2 9h20M7 9l3-6m7 6-3-6M10 13v3m4-3v3",
  plus: "M5 12h14M12 5v14",
  next: "m9 6 6 6-6 6",
  back: "m10 6-6 6 6 6M5 12h15",
  check: "m4 12 5 5L20 6",
  repeat: "M5 8a8 8 0 0 1 14-1l2 3m0-6v6h-6m4 6a8 8 0 0 1-14 1l-2-3m0 6v-6h6",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2",
  wish: "M20 9c0 4-4 7-8 11-4-4-8-7-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3Z",
  history: "M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21zM9 8h6m-6 4h5",
  external: "M10 5H4v15h15v-6M13 4h7v7m0-7L10 14",
  edit: "M15 5l4 4M4 20l5-1L21 7l-4-4L5 15z",
};

export function ShopIcon({
  name,
  className = "size-5",
}: {
  name: keyof typeof paths;
  className?: string;
}) {
  return (
    <svg
      className={className + " shrink-0"}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
