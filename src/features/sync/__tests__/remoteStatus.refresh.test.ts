import {
  mockGetDoc,
  setupSyncTestEnvironment,
} from "./sync.test.utils";
import { refreshSyncStatusFromStoredRemote } from "../sync/remoteStatus";
import { getSyncStatus, setSyncStatus } from "../sync/statusStore";
import * as localData from "../sync/localData";

jest.mock("../sync/localData", () => ({
  collectLocalSyncData: jest.fn(),
  getLocalLastModified: jest.fn(),
  saveSyncDataToLocal: jest.fn(),
  hasLocalData: jest.fn(),
}));

const mockGetLocalLastModified = localData.getLocalLastModified as jest.Mock;

const T_LOCAL = 1_000_000;
const T_REMOTE_NEWER = 2_000_000;

describe("refreshSyncStatusFromStoredRemote", () => {
  beforeEach(() => {
    setupSyncTestEnvironment();
    (localData.collectLocalSyncData as jest.Mock).mockReturnValue({});
  });

  it("保存済みの remoteLastModified とローカルの時刻を比べ直す（通信しない）", () => {
    setSyncStatus({ remoteLastModified: T_LOCAL, hasRemoteChanges: false });
    mockGetLocalLastModified.mockReturnValue(T_REMOTE_NEWER);

    refreshSyncStatusFromStoredRemote();

    expect(mockGetDoc).not.toHaveBeenCalled();
    expect(getSyncStatus()).toEqual(
      expect.objectContaining({
        remoteLastModified: T_LOCAL,
        localLastModified: T_REMOTE_NEWER,
        hasRemoteChanges: false,
        hasLocalChanges: true,
      }),
    );
  });

  it("保存済みの remoteLastModified が無ければリモートの時刻なしとして比べる", () => {
    mockGetLocalLastModified.mockReturnValue(T_LOCAL);

    refreshSyncStatusFromStoredRemote();

    expect(getSyncStatus()).toEqual(
      expect.objectContaining({
        remoteLastModified: null,
        hasRemoteChanges: false,
        hasLocalChanges: true,
      }),
    );
  });

  it("ローカルにもリモートにも時刻が無ければ変更なしにする", () => {
    mockGetLocalLastModified.mockReturnValue(0);

    refreshSyncStatusFromStoredRemote();

    expect(getSyncStatus()).toEqual(
      expect.objectContaining({
        localLastModified: null,
        remoteLastModified: null,
        hasRemoteChanges: false,
        hasLocalChanges: false,
      }),
    );
  });
});
