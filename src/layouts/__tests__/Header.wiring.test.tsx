import { render, screen } from "@testing-library/react";
import { Header } from "../Header";
import {
  downloadFromFirestore,
  getSyncStatusSnapshot,
  isSyncUploadCancelledError,
  resetStaleSyncingState,
  scheduleRefreshSyncStatusFromStoredRemote,
  subscribeSyncStatus,
  uploadToFirestore,
  watchRemoteChanges,
} from "@/features/sync/homeSync";
import { getSettings } from "@/features/settings/storage";
import { getTodoLists } from "@/features/todo-lists/storage";
import {
  getSelectedTodoListId,
  setSelectedTodoListId,
} from "@/features/todo-lists/selectedTodoList";
import { useHeaderSyncController } from "@/hooks/useHeaderSyncController";
import { useHeaderMenuController } from "@/hooks/useHeaderMenuController";

let mockLoading = false;

jest.mock("@/features/auth", () => ({
  useAuth: () => ({
    user: null,
    loading: mockLoading,
    signOut: jest.fn(),
    isAdmin: false,
  }),
}));

jest.mock("@/hooks/useHeaderSyncController", () => ({
  useHeaderSyncController: jest.fn(() => ({
    syncStatus: {
      isSyncing: false,
      lastSyncTime: null,
      hasRemoteChanges: false,
      hasLocalChanges: false,
      error: null,
    },
    handleUploadClick: jest.fn(),
    handleDownloadClick: jest.fn(),
  })),
}));

jest.mock("@/hooks/useHeaderMenuController", () => ({
  useHeaderMenuController: jest.fn(() => ({
    isMenuOpen: true,
    setIsMenuOpenAction: jest.fn(),
    filteredMenuItems: [],
    onNavigateAction: jest.fn(),
    onLogoutAction: jest.fn(),
  })),
}));

describe("Header wiring", () => {
  it("同期とメニューの実関数をコントローラへ渡す", () => {
    render(
      <Header
        onNavigateAction={jest.fn()}
        currentPage="home"
        isEditMode={false}
        onToggleEditModeAction={jest.fn()}
      />,
    );

    const syncDeps = (useHeaderSyncController as jest.Mock).mock.calls[0][0];
    expect(syncDeps.subscribeSyncStatus).toBe(subscribeSyncStatus);
    expect(syncDeps.getSyncStatusSnapshot).toBe(getSyncStatusSnapshot);
    expect(syncDeps.resetStaleSyncingState).toBe(resetStaleSyncingState);
    expect(syncDeps.scheduleRefreshSyncStatusFromStoredRemote).toBe(
      scheduleRefreshSyncStatusFromStoredRemote,
    );
    expect(syncDeps.watchRemoteChanges).toBe(watchRemoteChanges);
    expect(syncDeps.uploadToFirestore).toBe(uploadToFirestore);
    expect(syncDeps.downloadFromFirestore).toBe(downloadFromFirestore);
    expect(syncDeps.isSyncUploadCancelledError).toBe(
      isSyncUploadCancelledError,
    );

    const menuDeps = (useHeaderMenuController as jest.Mock).mock.calls[0][0]
      .menuDataDeps;
    expect(menuDeps.getSettings).toBe(getSettings);
    expect(menuDeps.getTodoLists).toBe(getTodoLists);
    expect(menuDeps.getSelectedTodoListId).toBe(getSelectedTodoListId);
    expect(menuDeps.setSelectedTodoListId).toBe(setSelectedTodoListId);
  });

  it.each([true, false])(
    "照会中（loading=%s）は同期とログアウトを押せない",
    (loading) => {
      mockLoading = loading;
      render(
        <Header
          onNavigateAction={jest.fn()}
          currentPage="home"
          isEditMode={false}
          onToggleEditModeAction={jest.fn()}
        />,
      );

      for (const button of [
        screen.getByLabelText("クラウドへアップロード"),
        screen.getByLabelText("クラウドからダウンロード"),
        screen.getByRole("menuitem", { name: /ログアウト/ }),
      ]) {
        expect(button.hasAttribute("disabled")).toBe(loading);
      }
    },
  );
});
