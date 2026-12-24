import { pickFields } from "@/lib/pickFields";
import type { MonitoredLine } from "./constants";

type TrainDelayStateResultArgs = {
  availableLines: typeof import("./constants").AVAILABLE_LINES;
  handleAddLine: () => void;
  handleRemoveLine: (lineId: string) => void;
  monitoredLines: MonitoredLine[];
  selectedLineInput: string;
  setSelectedLineInput: React.Dispatch<React.SetStateAction<string>>;
  setTrainDelayEnabled: React.Dispatch<React.SetStateAction<boolean>>;
  trainDelayEnabled: boolean;
};

export const createTrainDelayStateResult = (args: TrainDelayStateResultArgs) =>
  pickFields(
    args,
    "trainDelayEnabled",
    "setTrainDelayEnabled",
    "selectedLineInput",
    "setSelectedLineInput",
    "monitoredLines",
    "handleAddLine",
    "handleRemoveLine",
    "availableLines",
  );
