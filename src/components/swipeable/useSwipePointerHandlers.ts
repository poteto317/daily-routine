import { useCallback } from "react";
import { useSwipeWindowEvents } from "./useSwipeWindowEvents";

type Params = {
  isDragging: boolean;
  handleStart: (clientX: number) => void;
  handleMove: (clientX: number) => void;
  handleEnd: () => void;
};

export const useSwipePointerHandlers = ({
  isDragging,
  handleStart,
  handleMove,
  handleEnd,
}: Params) => {
  const handleTouchStart = useCallback(
    (e: React.TouchEvent) => {
      handleStart(e.touches[0].clientX);
    },
    [handleStart],
  );

  const handleTouchMove = useCallback(
    (e: React.TouchEvent) => {
      handleMove(e.touches[0].clientX);
    },
    [handleMove],
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      handleStart(e.clientX);
    },
    [handleStart],
  );

  const handleMouseMove = useCallback(
    (e: MouseEvent) => handleMove(e.clientX),
    [handleMove],
  );

  useSwipeWindowEvents({
    isDragging,
    onMouseMove: handleMouseMove,
    onMouseUp: handleEnd,
  });

  return {
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd: handleEnd,
    handleMouseDown,
  };
};
