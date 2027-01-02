import { render } from "@testing-library/react";
import { getUndoOffer } from "@/lib/undo";
import { offerUndo } from "@/lib/undo/undoOffer";
import { PageLayout } from "../PageLayout";

jest.mock("../pageComponentResolver", () => ({
  resolvePageContent: () => null,
}));

jest.mock("@/layouts", () => ({
  Header: () => <header>ヘッダー</header>,
}));

it("別の画面へ移ると「元に戻す」を取り下げ、同じ画面の再描画では残す", () => {
  const props = {
    onNavigateAction: jest.fn(),
    onToggleEditModeAction: jest.fn(),
  };
  const { rerender } = render(
    <PageLayout currentPage="home" isEditMode={false} {...props} />,
  );
  offerUndo({ message: "削除しました", undo: () => "restored" });

  rerender(<PageLayout currentPage="home" isEditMode {...props} />);
  expect(getUndoOffer()).not.toBeNull();

  rerender(<PageLayout currentPage="calendar" isEditMode {...props} />);
  expect(getUndoOffer()).toBeNull();
});
