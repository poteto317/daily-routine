import { type AppSettings } from "@/types/routine";
import {
  type AppearanceOption,
  getUpdatedSettingsForSwipeAction,
  SWIPE_ACTION_OPTIONS,
  THEME_OPTIONS,
} from "../helpers/appearance";
import texts from "../locales/ja.json";

type Props = {
  settings: AppSettings;
  setSettings: (settings: AppSettings) => void;
  handleThemeChange: (newTheme: "light" | "dark" | "auto") => void;
};

export const AppearanceSection = ({
  settings,
  setSettings,
  handleThemeChange,
}: Props) => {
  return (
    <>
      <div>
        <div className="flex items-center gap-2 mb-2">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-700">
            {texts.appearance.themeLabel}
          </label>
          <span className="px-2 py-0.5 text-xs font-medium bg-blue-100 dark:bg-blue-100 text-blue-600 dark:text-blue-700 rounded">
            {texts.appearance.betaLabel}
          </span>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-600 mb-3">
          {texts.appearance.themeDescription}
        </p>
        <AppearanceOptions
          name="theme"
          options={THEME_OPTIONS}
          selected={settings.theme}
          onChange={handleThemeChange}
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-700 mb-2">
          {texts.appearance.swipeActionLabel}
        </label>
        <p className="text-xs text-gray-500 dark:text-gray-600 mb-3">
          {texts.appearance.swipeActionDescription}
        </p>
        <AppearanceOptions
          name="swipeAction"
          options={SWIPE_ACTION_OPTIONS}
          selected={settings.swipeAction}
          onChange={(value) =>
            setSettings(getUpdatedSettingsForSwipeAction(settings, value))
          }
        />
      </div>
    </>
  );
};

function AppearanceOptions<T extends string>({
  name,
  options,
  selected,
  onChange,
}: {
  name: string;
  options: AppearanceOption<T>[];
  selected: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="space-y-2">
      {options.map((item) => (
        <label
          key={item.value}
          className="flex items-center gap-3 p-3 border border-gray-300 dark:border-gray-600 rounded-lg cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-200 transition-colors"
        >
          <input
            type="radio"
            name={name}
            value={item.value}
            checked={selected === item.value}
            onChange={() => onChange(item.value)}
            className="w-4 h-4 text-blue-600"
          />
          <div>
            <div className="font-medium text-gray-900 dark:text-gray-900">
              {item.title}
            </div>
            <div className="text-xs text-gray-500 dark:text-gray-600">
              {item.description}
            </div>
          </div>
        </label>
      ))}
    </div>
  );
}
