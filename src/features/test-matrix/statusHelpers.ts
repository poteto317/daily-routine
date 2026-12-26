import type { DetailTestCase } from "./detailedTestCases";
import type { CheckStatus, TestField } from "./types";

type DeviceStatuses = Record<TestField, CheckStatus>;

type StatusCounts = {
  okCount: number;
  ngCount: number;
  uncheckedCount: number;
};

const STATUS_CYCLE: CheckStatus[] = ["unchecked", "ok", "ng", "na"];

export const STATUS_DISPLAY: Record<
  CheckStatus,
  { label: string; emoji: string; color: string }
> = {
  unchecked: {
    label: "未確認",
    emoji: "⬜",
    color: "bg-gray-100 text-gray-500",
  },
  ok: { label: "OK", emoji: "✅", color: "bg-green-100 text-green-700" },
  ng: { label: "NG", emoji: "❌", color: "bg-red-100 text-red-700" },
  na: { label: "対象外", emoji: "➖", color: "bg-gray-200 text-gray-500" },
};

export const nextStatus = (status: CheckStatus): CheckStatus => {
  const index = STATUS_CYCLE.indexOf(status);
  return STATUS_CYCLE[(index + 1) % STATUS_CYCLE.length];
};

export const calculateStatusFromDetails = (
  detailCases: DetailTestCase[],
  field: TestField,
): CheckStatus => {
  if (detailCases.length === 0) return "unchecked";

  const statuses = detailCases.map((detailCase) => detailCase[field]);

  if (statuses.some((status) => status === "ng")) {
    return "ng";
  }

  if (statuses.every((status) => status === "ok")) {
    return "ok";
  }

  if (statuses.every((status) => status === "na")) {
    return "na";
  }

  return "unchecked";
};

/**
 * PC と SP の状態の組を数える。
 * OK は両方が ok、NG と未確認はどちらかが当てはまるもの。
 * 片方が ng でもう片方が unchecked の組は、NG と未確認の両方に数える。
 */
export const countDeviceStatuses = (
  statuses: DeviceStatuses[],
): StatusCounts => ({
  okCount: statuses.filter(({ pc, sp }) => pc === "ok" && sp === "ok").length,
  ngCount: statuses.filter(({ pc, sp }) => pc === "ng" || sp === "ng").length,
  uncheckedCount: statuses.filter(
    ({ pc, sp }) => pc === "unchecked" || sp === "unchecked",
  ).length,
});
