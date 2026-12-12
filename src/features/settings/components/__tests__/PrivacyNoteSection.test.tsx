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
