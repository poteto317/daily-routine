import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { WorkoutExerciseSettingsSection } from "./WorkoutExerciseSettingsSection";

const meta = {
  title: "Features/WorkoutTracker/WorkoutExerciseSettingsSection",
  component: WorkoutExerciseSettingsSection,
  tags: ["autodocs"],
} satisfies Meta<typeof WorkoutExerciseSettingsSection>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
