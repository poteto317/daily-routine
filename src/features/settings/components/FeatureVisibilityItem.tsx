"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { CSSProperties, ReactNode, Ref } from "react";
import { ToggleSwitch } from "@/components";
import {
  getFeatureThumbClassName,
  getFeatureToggleClassName,
} from "../helpers/featureVisibility";
import texts from "../locales/ja.json";

type Props = {
  label: string;
  icon: string;
  checked: boolean;
  onToggleAction: () => void;
};

type RowProps = Props & {
  handle?: ReactNode;
  rowRef?: Ref<HTMLDivElement>;
  style?: CSSProperties;
};

/** 表示設定の 1 行。並び替えできない行はこのまま使う。 */
export const FeatureVisibilityItem = ({
  label,
  icon,
  checked,
  onToggleAction,
  handle,
  rowRef,
  style,
}: RowProps) => (
  <div
    ref={rowRef}
    style={style}
    className="flex items-center justify-between gap-2 p-3 bg-gray-50 dark:bg-gray-200 rounded-lg"
  >
    <div className="flex items-center gap-2 min-w-0">
      {handle}
      <span className="text-sm font-medium text-gray-700 dark:text-gray-700">
        {icon} {label}
      </span>
    </div>
    <ToggleSwitch
      checked={checked}
      label={label}
      onToggle={onToggleAction}
      className={getFeatureToggleClassName(checked)}
      thumbClassName={getFeatureThumbClassName(checked)}
    />
  </div>
);

/** ⠿ ハンドルから並び替えできる行。 */
export const SortableFeatureVisibilityItem = ({
  id,
  ...props
}: Props & { id: string }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  return (
    <FeatureVisibilityItem
      {...props}
      rowRef={setNodeRef}
      style={{
        // グリッドの行は高さが違うことがあるので、拡大縮小は当てない
        transform: CSS.Translate.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
      }}
      handle={
        <button
          type="button"
          {...attributes}
          {...listeners}
          style={{ touchAction: "none" }}
          className="shrink-0 cursor-grab active:cursor-grabbing select-none text-lg leading-none text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-700"
          aria-label={`${props.label}${texts.featureVisibility.reorderLabelSuffix}`}
        >
          ⠿
        </button>
      }
    />
  );
};
