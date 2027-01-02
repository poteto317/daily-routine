"use client";

import { useEffect } from "react";
import { Header } from "@/layouts";
import { clearUndoOffer } from "@/lib/undo";
import { type PageType } from "./types";
import { resolvePageContent } from "./pageComponentResolver";
import { NavigationContextProvider } from "./NavigationContext";
import { PageLoadErrorBoundary } from "./PageLoadErrorBoundary";

export interface PageLayoutProps {
  currentPage: PageType;
  isEditMode: boolean;
  onNavigateAction: (page: PageType) => void;
  onToggleEditModeAction: () => void;
  children?: React.ReactNode;
}

/**
 * ページレイアウトコンポーネント
 * ヘッダーとページコンテンツの切り替えを管理する
 */
export const PageLayout = ({
  currentPage,
  isEditMode,
  onNavigateAction,
  onToggleEditModeAction,
  children,
}: PageLayoutProps) => {
  // 画面を離れた後に元へ戻すと、移った先の画面の表示と保存データが食い違う
  useEffect(() => () => clearUndoOffer(), [currentPage]);

  const pageContent = resolvePageContent(currentPage);

  return (
    <>
      <Header
        onNavigateAction={onNavigateAction}
        currentPage={currentPage}
        isEditMode={isEditMode}
        onToggleEditModeAction={onToggleEditModeAction}
      />
      {pageContent ? (
        <PageLoadErrorBoundary
          key={currentPage}
          onNavigateHomeAction={() => onNavigateAction("home")}
        >
          <NavigationContextProvider value={onNavigateAction}>
            {pageContent}
          </NavigationContextProvider>
        </PageLoadErrorBoundary>
      ) : (
        children
      )}
    </>
  );
};
