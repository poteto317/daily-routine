"use client";

import { lazy, Suspense } from "react";
import { FullScreenLoading } from "@/components/FullScreenLoading";
import { AuthenticatedPage } from "@/features/auth/AuthenticatedPage";
import { HOME_PAGE_TEXT } from "@/features/routine/pages/homePagePresentation";
import { loadHome, warmHome } from "./loadHome";

void warmHome();

const HomePage = lazy(async () => {
  const home = await loadHome();
  return { default: home.HomePage };
});

export default function Home() {
  return (
    <AuthenticatedPage>
      <Suspense
        fallback={<FullScreenLoading message={HOME_PAGE_TEXT.loading} />}
      >
        <HomePage />
      </Suspense>
    </AuthenticatedPage>
  );
}
