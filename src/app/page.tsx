"use client";

import { useEffect, useState } from "react";
import { FullScreenLoading } from "@/components/FullScreenLoading";
import { AuthenticatedPage } from "@/features/auth/AuthenticatedPage";
import { HOME_PAGE_TEXT } from "@/features/routine/pages/homePagePresentation";
import { loadHome, warmHome } from "./loadHome";

void warmHome();

// 初回の Suspense 解除待ちを避け、先読み済みのコードを取得次第描画する。
function HomeContent() {
  const [result, setResult] = useState<
    Awaited<ReturnType<typeof loadHome>> | { error: unknown }
  >();

  useEffect(() => {
    let active = true;
    void loadHome().then(
      (home) => {
        if (active) setResult(home);
      },
      (error: unknown) => {
        if (active) setResult({ error });
      },
    );
    return () => {
      active = false;
    };
  }, []);

  if (!result) return <FullScreenLoading message={HOME_PAGE_TEXT.loading} />;
  if ("error" in result) throw result.error;
  return <result.HomePage />;
}

export default function Home() {
  return (
    <AuthenticatedPage>
      <HomeContent />
    </AuthenticatedPage>
  );
}
