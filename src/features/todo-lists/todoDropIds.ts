import type { DragEndEvent } from "@dnd-kit/core";

export const getTodoDropIds = ({ active, over }: DragEndEvent) => {
  if (!over) return null;
  const from = String(active.id);
  const to = String(over.id);
  return from === to ? null : { from, to };
};
