import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { WeatherLocationSettingsSection } from "./WeatherLocationSettingsSection";

const meta: Meta<typeof WeatherLocationSettingsSection> = {
  component: WeatherLocationSettingsSection,
};

export default meta;
type Story = StoryObj<typeof WeatherLocationSettingsSection>;

export const Default: Story = {};
