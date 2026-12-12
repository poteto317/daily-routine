import { getHeaderMenuItemData } from "@/hooks/headerMenuItemData";
import type { HeaderMenuDataDeps } from "@/hooks/headerMenuDataDeps";

const menuDataDeps: HeaderMenuDataDeps = {
  getSettings: jest.fn(),
  getTodoLists: jest.fn(() => []),
  getSelectedTodoListId: jest.fn(() => null),
  setSelectedTodoListId: jest.fn(),
};

const mockGetSettings = menuDataDeps.getSettings as jest.MockedFunction<
  HeaderMenuDataDeps["getSettings"]
>;
const mockGetTodoLists = menuDataDeps.getTodoLists as jest.MockedFunction<
  HeaderMenuDataDeps["getTodoLists"]
>;
const mockGetSelectedTodoListId =
  menuDataDeps.getSelectedTodoListId as jest.MockedFunction<
    HeaderMenuDataDeps["getSelectedTodoListId"]
  >;

const baseSettings = {
  visibleFeatures: {
    journal: true,
    weeklyLog: true,
    calendar: true,
    statistics: true,
    pomodoro: true,
    worktracker: true,
    weightTracker: true,
    workoutTracker: true,
    meal: true,
    budget: true,
    weather: true,
    preset: true,
    todoLists: true,
    syncManagement: true,
    testMatrix: true,
    accountAdmin: true,
  },
};

describe("headerMenuItemData", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetSettings.mockReturnValue(baseSettings);
  });

  it("メニュー未展開時は settings と todo storage を読まない", () => {
    const result = getHeaderMenuItemData(false, menuDataDeps);

    expect(mockGetSettings).not.toHaveBeenCalled();
    expect(mockGetTodoLists).not.toHaveBeenCalled();
    expect(mockGetSelectedTodoListId).not.toHaveBeenCalled();
    expect(result.menuOrder).toEqual([]);
    expect(result.todoLists).toEqual([]);
    expect(result.currentSelectedId).toBeNull();
    expect(result.setSelectedTodoListId).toBe(
      menuDataDeps.setSelectedTodoListId,
    );
  });

  it("Todo 非表示時は settings だけ読み、Todo storage は読まない", () => {
    mockGetSettings.mockReturnValue({
      ...baseSettings,
      visibleFeatures: {
        ...baseSettings.visibleFeatures,
        todoLists: false,
      },
      menuOrder: ["weather"],
    });

    const result = getHeaderMenuItemData(true, menuDataDeps);

    expect(mockGetSettings).toHaveBeenCalled();
    expect(mockGetTodoLists).not.toHaveBeenCalled();
    expect(mockGetSelectedTodoListId).not.toHaveBeenCalled();
    expect(result.todoListsVisible).toBe(false);
    expect(result.menuOrder).toEqual(["weather"]);
    expect(result.todoLists).toEqual([]);
  });

  it("メニュー展開時は settings と Todo 関連データをまとめて返す", () => {
    mockGetSettings.mockReturnValue({
      ...baseSettings,
      menuOrder: ["journal", "weather"],
    });
    mockGetTodoLists.mockReturnValue([
      {
        id: "list-1",
        title: "買い物",
      },
    ]);
    mockGetSelectedTodoListId.mockReturnValue("list-1");

    const result = getHeaderMenuItemData(true, menuDataDeps);

    expect(menuDataDeps.getSettings).toBe(mockGetSettings);
    expect(mockGetSettings).toHaveBeenCalled();
    expect(mockGetTodoLists).toHaveBeenCalled();
    expect(mockGetSelectedTodoListId).toHaveBeenCalled();
    expect(result.visibleFeatures).toEqual(baseSettings.visibleFeatures);
    expect(result.menuOrder).toEqual(["journal", "weather"]);
    expect(result.todoLists).toEqual([
      expect.objectContaining({ id: "list-1", title: "買い物" }),
    ]);
    expect(result.currentSelectedId).toBe("list-1");
    expect(result.setSelectedTodoListId).toBe(
      menuDataDeps.setSelectedTodoListId,
    );
  });
});
