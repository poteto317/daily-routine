"use client";

import { lazy, Suspense } from "react";
import { FullScreenLoading } from "@/components/FullScreenLoading";
import { AuthenticatedPage } from "@/features/auth/AuthenticatedPage";
import { HOME_PAGE_TEXT } from "@/features/routine/pages/homePagePresentation";

const HomePage = lazy(async () => {
  const home = await import(
    /* webpackChunkName: "authenticated-home" */ "@/features/routine/pages/HomePage"
  );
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
