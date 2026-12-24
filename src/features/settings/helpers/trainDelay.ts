import texts from "../locales/ja.json";
type LineOption = { id: string; name: string; company: string };

export const getMonitoredLinesCountLabel = (count: number): string => {
  return `${texts.monitoredLines.listLabelPrefix} (${count})`;
};

export {
  getSettingsToggleClassName as getTrainDelayToggleClassName,
  getSettingsThumbClassName as getTrainDelayThumbClassName,
} from "./toggleStyles";

export const isAddLineButtonDisabled = (selectedLineInput: string): boolean => {
  return !selectedLineInput;
};

export const getLineOptionLabel = (line: LineOption): string => {
  return `${line.company} - ${line.name}`;
};
