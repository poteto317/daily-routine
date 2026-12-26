import {
  DATA_MANAGEMENT_MESSAGES,
  DATA_OPTION_ITEMS,
  getExportButtonViewState,
  getImportButtonViewState,
  getUpdatedTransferOptions,
} from "../helpers/dataManagement";
import {
  EMPTY_TRANSFER_OPTIONS,
  type TransferOptions,
} from "../state/constants";
import { TRANSFER_GROUPS } from "../state/dataTransferGroups";

describe("settings data management helpers", () => {
  const someOptions: TransferOptions = {
    ...EMPTY_TRANSFER_OPTIONS,
    routines: true,
  };

  it("転送対象の表示順と確認文の差し込みを保つ", () => {
    expect(DATA_OPTION_ITEMS.map(({ label }) => label)).toEqual([
      "ルーティン登録データ",
      "今日の進捗データ",
      "達成カレンダー・統計データ（全履歴）",
      "アプリ設定",
      "記録（ジャーナル・業務日誌・体重・運動・食事・ポモドーロ・作業）",
      "Todoリスト",
      "買い物リスト",
      "家計簿",
      "プリセット",
    ]);
    expect(DATA_MANAGEMENT_MESSAGES.confirmImport(["設定", "$&"])).toBe(
      "以下のデータをインポートします（現在のデータは上書きされます）：\n\n設定, $&\n\n続行しますか？",
    );
  });
  it("export button は選択なしや import success を優先して無効化する", () => {
    expect(
      getExportButtonViewState("idle", "idle", EMPTY_TRANSFER_OPTIONS),
    ).toEqual({
      disabled: true,
      className: "bg-gray-400 text-white cursor-not-allowed",
      label: "💾 選択したデータをエクスポート",
    });

    expect(getExportButtonViewState("success", "idle", someOptions)).toEqual({
      disabled: false,
      className: "bg-green-600 text-white",
      label: "✓ エクスポート完了！",
    });

    expect(
      getImportButtonViewState("idle", EMPTY_TRANSFER_OPTIONS).disabled,
    ).toBe(true);
    expect(getImportButtonViewState("idle", someOptions).disabled).toBe(false);
  });

  it("import button の状態と transfer option 更新を返す", () => {
    expect(getImportButtonViewState("success", someOptions)).toEqual({
      disabled: true,
      className: "bg-green-600 text-white cursor-wait",
      label: "✓ インポート完了！ページをリロード中...",
    });

    expect(
      getUpdatedTransferOptions(EMPTY_TRANSFER_OPTIONS, "settings", true),
    ).toEqual({
      ...EMPTY_TRANSFER_OPTIONS,
      settings: true,
    });
    // 項目はグループ定義表から導く。表に足したのに一覧へ出ない、を防ぐ
    expect(DATA_OPTION_ITEMS).toHaveLength(TRANSFER_GROUPS.length);
    expect(DATA_OPTION_ITEMS.map((item) => item.key)).toEqual(
      TRANSFER_GROUPS.map((group) => group.key),
    );
    expect(DATA_MANAGEMENT_MESSAGES.confirmImport(["設定", "履歴"])).toContain(
      "設定, 履歴",
    );
  });
});
