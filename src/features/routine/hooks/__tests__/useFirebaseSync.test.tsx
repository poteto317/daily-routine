import React from "react";
import { render, waitFor } from "@testing-library/react";
import { useFirebaseSync } from "../useFirebaseSync";
import * as syncFeature from "@/features/sync/homeSync";

jest.mock("@/lib/firebase", () => ({
  isFirebaseConfigured: true,
}));

jest.mock("@/features/sync/homeSync", () => ({
  watchRemoteChanges: jest.fn(),
}));

const mockWatchRemoteChanges =
  syncFeature.watchRemoteChanges as jest.MockedFunction<
    typeof syncFeature.watchRemoteChanges
  >;

const TestComponent = () => {
  useFirebaseSync();
  return null;
};

describe("useFirebaseSync", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("初回マウント時にリモート監視を開始する（認証は購読側）", async () => {
    const unsubscribe = jest.fn();
    mockWatchRemoteChanges.mockReturnValue(unsubscribe);

    render(<TestComponent />);

    await waitFor(() => {
      expect(mockWatchRemoteChanges).toHaveBeenCalledTimes(1);
    });
  });

  it("アンマウント時に監視解除関数を呼ぶ", () => {
    const unsubscribe = jest.fn();
    mockWatchRemoteChanges.mockReturnValue(unsubscribe);

    const { unmount } = render(<TestComponent />);
    unmount();

    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
