import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { WorkTemplate } from "@/types/routine";
import { WorkTrackerTemplateInsights } from "./WorkTrackerTemplateInsights";

// 選んだテンプレートの記録が無いときは何も表示しない。

const template: WorkTemplate = {
  id: "tmpl-1",
  name: "コーディング",
  createdAt: "2026-01-01T00:00:00+09:00",
  updatedAt: "2026-01-01T00:00:00+09:00",
  lastUsedAt: "2026-05-22T09:00:00+09:00",
};

const makeSession = (
  id: string,
  date: string,
  duration: number,
  notes?: string,
) => ({
  id,
  workTemplateId: "tmpl-1",
  workName: "コーディング",
  mood: "good" as const,
  startTime: `${date}T09:00:00+09:00`,
  endTime: `${date}T10:30:00+09:00`,
  duration,
  notes,
  createdAt: `${date}T09:00:00+09:00`,
});

const sessionsByTemplate = new Map([
  [
    template.id,
    [
      makeSession("s-3", "2026-05-22", 6000, "新記録！"),
      makeSession("s-2", "2026-05-21", 4800),
      makeSession("s-1", "2026-05-20", 5400, "集中できた"),
    ],
  ],
]);

const meta = {
  title: "Features/WorkTracker/WorkTrackerTemplateInsights",
  component: WorkTrackerTemplateInsights,
  parameters: { layout: "padded" },
  args: { sessionsByTemplate },
} satisfies Meta<typeof WorkTrackerTemplateInsights>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithStats: Story = {
  args: {
    selectedTemplate: template,
    workName: "コーディング",
    elapsedTime: 3600,
  },
};

export const LongSession: Story = {
  args: {
    selectedTemplate: template,
    workName: "コーディング",
    elapsedTime: 7200,
  },
};

export const NoTemplate: Story = {
  args: {
    selectedTemplate: null,
    workName: "",
    elapsedTime: 0,
  },
};
