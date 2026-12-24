"use client";

import { useEffect, useState } from "react";
import { formatDuration } from "@/lib/storage";
import texts from "./locales/ja.json";
import { getProgressLabel } from "./helpers";

interface ProgressBarProps {
  completedMinutes: number;
  totalMinutes: number;
  progressPercentage: number;
}

const initialProgress: ProgressBarProps = {
  completedMinutes: 0,
  totalMinutes: 0,
  progressPercentage: 0,
};

const ProgressBarDisplay = ({
  progressPercentage,
  completedMinutes,
  totalMinutes,
}: ProgressBarProps) => {
  return (
    <div className="bg-linear-to-r from-blue-500 to-indigo-500 rounded-lg p-4 text-white">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">{texts.progressBar.title}</span>
        <span className="text-2xl font-bold">
          {getProgressLabel(progressPercentage)}
        </span>
      </div>
      <div className="mt-2 bg-white/20 rounded-full h-2 overflow-hidden">
        <div
          className="bg-white h-full transition-all duration-500"
          style={{ width: `${progressPercentage}%` }}
        />
      </div>
      <div className="mt-2 text-xs text-white/80 text-right">
        {formatDuration(completedMinutes)} / {formatDuration(totalMinutes)}
      </div>
    </div>
  );
};

/** 初回描画の後、ゼロから現在の進捗までバーを伸ばす。 */
const ProgressBar = (props: ProgressBarProps) => {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setMounted(true), 0);
    return () => clearTimeout(timer);
  }, []);

  return <ProgressBarDisplay {...(mounted ? props : initialProgress)} />;
};

export default ProgressBar;
