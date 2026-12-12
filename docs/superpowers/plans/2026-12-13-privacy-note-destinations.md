# 設定画面に外部への送信先を明記する 実装プラン

設計書: docs/superpowers/specs/2026-12-13-privacy-note-destinations-design.md

## Task 1: 注記の書き換え

- [ ] Step 1: `src/features/settings/components/__tests__/PrivacyNoteSection.test.tsx` を新規作成し、12 件すべて失敗することを確認する（`npx jest src/features/settings/components/__tests__/PrivacyNoteSection`）。

```tsx
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";

import { PrivacyNoteSection } from "../PrivacyNoteSection";

describe("PrivacyNoteSection", () => {
  it("天気の送信先と目的を示す", () => {
    render(<PrivacyNoteSection />);
    expect(
      screen.getByText(
        "• 天気予報（アプリを開いたときの先読みを含みます）では、小数点以下 2 桁に丸めた位置情報を、予報の取得のために Open-Meteo へ、地名の取得のために OpenStreetMap（Nominatim）へ送ります",
      ),
    ).toBeInTheDocument();
  });

  it.each([
    /Firebase（Google）/,
    /reCAPTCHA/,
    /ルーティンと端末の識別子（FCM トークン）が Firebase に送られ/,
    /開発者のかんばんに掲載/,
    /Anthropic の Claude/,
    /API キー/,
    /アカウント情報（メールアドレスなど）/,
    /管理者が確認できます/,
    /アプリを開くと Google の reCAPTCHA/,
  ])("送信に関する項目 %s を示す", (pattern) => {
    render(<PrivacyNoteSection />);
    expect(screen.getByText(pattern)).toBeInTheDocument();
  });

  it.each([/サーバーには送信されず/, /完全にプライベート/])(
    "事実と違う文言 %s を出さない",
    (pattern) => {
      render(<PrivacyNoteSection />);
      expect(screen.queryByText(pattern)).not.toBeInTheDocument();
    },
  );
});
```

- [ ] Step 2: `src/features/settings/locales/ja.json` の `privacyNote.items` を、設計書の「決めたこと」1 の 8 項目に、その順で置き換える。`title` と `hint` とコンポーネントは変えない。置き換え後、Step 1 のコマンドで 12 件すべて成功することを確かめる。
- [ ] Step 3: `docs/04-reference/features.md` の「匿名認証とデータ保存に関する説明」を「データの保存先と外部への送信先に関する説明」に置き換える（`prettier --write` は掛けない）。
- [ ] Step 4: `npm test && npm run lint && npm run typecheck && npm run build` を通す。
