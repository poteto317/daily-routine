import { renderHook } from "@testing-library/react";
import { createHeaderMenuActionBindingsResult } from "@/hooks/headerMenuActionBindingsResult";
import { useHeaderLogout } from "@/hooks/useHeaderLogout";
import { useHeaderMenuActionBindings } from "@/hooks/useHeaderMenuActionBindings";
import { useHeaderMenuItems } from "@/hooks/useHeaderMenuItems";
import type { HeaderMenuDataDeps } from "@/hooks/headerMenuDataDeps";

jest.mock("@/hooks/headerMenuActionBindingsResult", () => ({
  createHeaderMenuActionBindingsResult: jest.fn(),
}));

jest.mock("@/hooks/useHeaderMenuItems", () => ({
  useHeaderMenuItems: jest.fn(),
}));

jest.mock("@/hooks/useHeaderLogout", () => ({
  useHeaderLogout: jest.fn(),
}));

const mockUseHeaderMenuItems = useHeaderMenuItems as jest.MockedFunction<
  typeof useHeaderMenuItems
>;
const mockUseHeaderLogout = useHeaderLogout as jest.MockedFunction<
  typeof useHeaderLogout
>;

describe("useHeaderMenuActionBindings", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (createHeaderMenuActionBindingsResult as jest.Mock).mockImplementation(
      (args) => args,
    );
  });

  it("menu items と logout handler を組み立てる", () => {
    const handleLogout = jest.fn();
    const filteredMenuItems = [{ id: "settings" }] as never;
    const signOut = jest.fn().mockResolvedValue(undefined);
    const closeMenu = jest.fn();
    const resultShape = {
      filteredMenuItems: [{ id: "settings" }] as never,
      onLogoutAction: jest.fn().mockResolvedValue(undefined),
      composed: true,
    };

    mockUseHeaderMenuItems.mockReturnValue(filteredMenuItems);
    mockUseHeaderLogout.mockReturnValue({ handleLogout });
    (createHeaderMenuActionBindingsResult as jest.Mock).mockReturnValue(
      resultShape,
    );

    const menuDataDeps: HeaderMenuDataDeps = {
      getSettings: jest.fn(),
      getTodoLists: jest.fn(() => []),
      getSelectedTodoListId: jest.fn(() => null),
      setSelectedTodoListId: jest.fn(),
    };

    const { result } = renderHook(() =>
      useHeaderMenuActionBindings(true, true, signOut, closeMenu, menuDataDeps),
    );

    expect(mockUseHeaderMenuItems).toHaveBeenCalledWith(
      true,
      true,
      menuDataDeps,
    );
    expect(mockUseHeaderMenuItems.mock.calls[0]?.[2]).toBe(menuDataDeps);
    expect(mockUseHeaderMenuItems.mock.calls[0]?.[2].getTodoLists).toBe(
      menuDataDeps.getTodoLists,
    );
    expect(mockUseHeaderLogout).toHaveBeenCalledWith({ signOut, closeMenu });
    expect(createHeaderMenuActionBindingsResult).toHaveBeenCalledWith({
      filteredMenuItems,
      onLogoutAction: handleLogout,
    });
    expect(result.current).toBe(resultShape);
  });
});
