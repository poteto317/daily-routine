import { useCallback, useState } from "react";
import type {
  DragEndEvent,
  DragStartEvent,
  SensorDescriptor,
  SensorOptions,
} from "@dnd-kit/core";
import { useSortableListSensors } from "@/hooks/useSortableListSensors";
import { getTodoDropIds } from "./todoDropIds";

const EMPTY_SENSORS: SensorDescriptor<SensorOptions>[] = [];

/** 表示順とデータ順が一致する一覧でだけ、終了時の ID を添字に変換する。 */
export const useTodoIndexedDragAndDrop = ({
  items,
  onReorder,
  onDragStarted,
  disabled,
}: {
  items: readonly { id: string }[];
  onReorder: (fromIndex: number, toIndex: number) => void;
  onDragStarted?: () => void;
  disabled?: boolean;
}) => {
  const [activeId, setActiveId] = useState<string | null>(null);
  const sensors = useSortableListSensors();
  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      setActiveId(String(event.active.id));
      onDragStarted?.();
    },
    [onDragStarted],
  );
  const handleDragCancel = useCallback(() => setActiveId(null), []);
  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      setActiveId(null);
      const ids = getTodoDropIds(event);
      if (!ids) return;
      const from = items.findIndex((item) => item.id === ids.from);
      const to = items.findIndex((item) => item.id === ids.to);
      if (from === -1 || to === -1) return;
      onReorder(from, to);
    },
    [items, onReorder],
  );
  return {
    activeId,
    sensors: disabled ? EMPTY_SENSORS : sensors,
    handleDragStart,
    handleDragEnd,
    handleDragCancel,
  };
};
