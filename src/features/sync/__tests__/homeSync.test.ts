import { waitFor } from "@testing-library/react";
import {
  watchRemoteChanges,
  uploadToFirestore,
  downloadFromFirestore,
} from "../homeSync";
import { setSyncStatus } from "../sync/statusStore";

let mockConfigured = true;
const mockWatch = jest.fn();
const mockUpload = jest.fn();
const mockDownload = jest.fn();
jest.mock("@/lib/firebase", () => ({
  get isFirebaseConfigured() {
    return mockConfigured;
  },
}));
jest.mock("../sync/statusStore", () => ({ setSyncStatus: jest.fn() }));
jest.mock("../sync", () => ({
  watchRemoteChanges: mockWatch,
  uploadToFirestore: mockUpload,
  downloadFromFirestore: mockDownload,
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockConfigured = true;
});

it("未設定または読み込み中に解除された場合は購読しない", async () => {
  mockConfigured = false;
  watchRemoteChanges(jest.fn());
  mockConfigured = true;
  watchRemoteChanges(jest.fn())();
  await import("../sync");
  expect(mockWatch).not.toHaveBeenCalled();
});

it("読み込み後に購読し、解除は一度だけ行う", async () => {
  const stop = jest.fn();
  const callback = jest.fn();
  mockWatch.mockReturnValueOnce(stop);
  const unsubscribe = watchRemoteChanges(callback);
  await waitFor(() => expect(mockWatch).toHaveBeenCalledWith(callback));
  unsubscribe();
  unsubscribe();
  expect(stop).toHaveBeenCalledTimes(1);
});

it("購読開始に失敗したら同期エラーを表示する", async () => {
  mockWatch.mockImplementationOnce(() => {
    throw Error();
  });
  const stop = watchRemoteChanges(jest.fn());
  await waitFor(() =>
    expect(setSyncStatus).toHaveBeenCalledWith({ error: expect.any(String) }),
  );
  stop();
});

it("転送オプションとエラーを引き継ぐ", async () => {
  await uploadToFirestore({ warnOnLargePayload: true });
  expect(mockUpload).toHaveBeenCalledWith({ warnOnLargePayload: true });
  mockDownload.mockRejectedValueOnce(Error("offline"));
  await expect(downloadFromFirestore({ reload: false })).rejects.toThrow(
    "offline",
  );
  expect(mockDownload).toHaveBeenCalledWith({ reload: false });
});
