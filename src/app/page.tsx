import { HomePage } from "@/features/routine/pages/HomePage";
import { AuthenticatedPage } from "@/features/auth/AuthenticatedPage";

/**
 * Next.jsアプリケーションのルートページ
 * HomePageコンポーネントをレンダリングする
 * @returns {JSX.Element}
 */
export default function Home() {
  return (
    <AuthenticatedPage>
      <HomePage />
    </AuthenticatedPage>
  );
}
