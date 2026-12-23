"use client";

import { useEffect, useState, type ComponentType } from "react";
import { PageContentLoading } from "./PageContentLoading";
import { getLoadedPage, loadPage, type FeaturePageType } from "./pageLoaders";

type PageLoadState = { Component: ComponentType } | { error: unknown } | null;

type FeaturePageProps = {
  page: FeaturePageType;
};

/**
 * 画面のコードを読み込んで描く。画面を替えるときは key も替える。
 * Suspense（next/dynamic も同じ）は、読み込み中の表示を一度出すと、
 * コードが届いても約 300 ミリ秒は画面を出さないため、使わない。
 */
export const FeaturePage = ({ page }: FeaturePageProps) => {
  const [state, setState] = useState<PageLoadState>(() => {
    const Component = getLoadedPage(page);
    return Component ? { Component } : null;
  });
  const isPending = state === null;

  useEffect(() => {
    if (!isPending) return;

    let isActive = true;
    loadPage(page).then(
      (Component) => {
        if (isActive) setState({ Component });
      },
      (error: unknown) => {
        if (isActive) setState({ error });
      },
    );
    return () => {
      isActive = false;
    };
  }, [isPending, page]);

  if (state === null) return <PageContentLoading />;
  // PageLoadErrorBoundary に渡す
  if ("error" in state) throw state.error;

  return <state.Component />;
};
