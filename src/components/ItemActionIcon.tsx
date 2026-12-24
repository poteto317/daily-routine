const paths = {
  delete: [
    "M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16",
  ],
  indent: ["M4 6h10M4 12h16M10 18h10", "M8 15l3-3-3-3"],
  edit: [
    "M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z",
  ],
};
type Props = { action: keyof typeof paths; large?: boolean };
export const ItemActionIcon = ({ action, large = false }: Props) => (
  <svg
    className={large ? "w-6 h-6" : "w-5 h-5"}
    fill="none"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth="2"
    viewBox="0 0 24 24"
    stroke="currentColor"
  >
    {paths[action].map((d) => (
      <path key={d} d={d} />
    ))}
  </svg>
);
