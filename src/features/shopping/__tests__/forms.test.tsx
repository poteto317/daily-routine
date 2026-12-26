import { fireEvent, render, screen } from "@testing-library/react";
import { ItemForm } from "../ItemForm";
import { OfferForm } from "../OfferForm";
import { PurchaseForm, CorrectionForm } from "../PurchaseForm";
import { regular, weekly, offer, purchase } from "../__fixtures__/shopping";

const today = "2025-01-07";
const onSave = jest.fn();
const onCancel = jest.fn();
const props = { onSave, onCancel };
const click = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
beforeEach(() => jest.clearAllMocks());

describe("品目フォーム", () => {
  it("品名だけで単発品を作れ、IMEの確定中には保存しない", () => {
    render(<ItemForm {...props} today={today} />);
    click("追加する");
    expect(screen.getByRole("alert")).toHaveTextContent("品名");
    const name = screen.getByLabelText("品名");
    fireEvent.compositionStart(name);
    change("品名", " 牛乳 ");
    fireEvent.keyDown(name, { key: "Enter", isComposing: true, keyCode: 229 });
    click("追加する");
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.compositionEnd(name);
    click("追加する");
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({
      kind: "once",
      name: "牛乳",
      note: "",
      schedule: null,
    });
  });
  it("確定した正常な入力だけ、保存直前にキーボードを閉じる", () => {
    const submit = jest.fn(() =>
      expect(document.activeElement).not.toBe(input),
    );
    render(<ItemForm onCancel={onCancel} onSave={submit} today={today} />);
    const input = screen.getByLabelText("品名");
    input.focus();
    click("追加する");
    expect(input).toHaveFocus();
    expect(submit).not.toHaveBeenCalled();
    fireEvent.compositionStart(input);
    change("品名", "豆乳");
    click("追加する");
    expect(input).toHaveFocus();
    expect(submit).not.toHaveBeenCalled();
    fireEvent.compositionEnd(input);
    click("追加する");
    expect(submit).toHaveBeenCalledTimes(1);
    expect(input).not.toHaveFocus();
  });
  it("明るい背景と暗い背景で入力例の色を切り替える", () => {
    render(<ItemForm {...props} today={today} />);
    expect(screen.getByLabelText("品名")).toHaveClass(
      "placeholder:text-slate-500",
      "dark:placeholder:text-slate-400",
    );
  });
  it("期限を指定したら間隔を変えても上書きしない。固定も選べる", () => {
    render(<ItemForm {...props} today={today} />);
    change("品名", "卵");
    fireEvent.click(screen.getByRole("radio", { name: "繰り返し" }));
    expect(screen.getByLabelText("次回購入日")).toHaveValue("2025-01-14");
    change("購入間隔（日）", "14");
    expect(screen.getByLabelText("次回購入日")).toHaveValue("2025-01-21");
    change("次回購入日", "2025-02-02");
    change("購入間隔（日）", "20");
    fireEvent.click(
      screen.getByRole("checkbox", { name: "購入間隔を自動調整" }),
    );
    click("追加する");
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "repeat",
        schedule: {
          days: 20,
          due: "2025-02-02",
          automatic: false,
          deferred: false,
        },
      }),
    );
  });
  it("購入歴がある場合は最新の購入日から提案し、手動変更後は通常提案に戻す", () => {
    render(
      <ItemForm
        {...props}
        today={today}
        item={{ ...regular, schedule: { ...weekly, deferred: true } }}
      />,
    );
    change("メモ", "詰め替え用");
    click("変更を保存");
    expect(onSave.mock.calls[0][0].schedule.deferred).toBe(true);
    change("購入間隔（日）", "10");
    expect(screen.getByLabelText("次回購入日")).toHaveValue("2025-01-11");
    click("変更を保存");
    expect(onSave.mock.calls[1][0].schedule).toEqual({
      ...weekly,
      due: "2025-01-11",
      days: 10,
    });
  });
  it("明示した日付の再計算は以前に手で設定した期日でなく購入日を基準にする", () => {
    render(
      <ItemForm
        {...props}
        today={today}
        item={{ ...regular, schedule: { ...weekly, due: "2025-01-20" } }}
      />,
    );
    expect(screen.getByLabelText("次回購入日")).toHaveValue("2025-01-20");
    change("次回購入日", "2025-01-22");
    click("間隔から再計算");
    expect(screen.getByLabelText("次回購入日")).toHaveValue("2025-01-08");
  });
  it("無効な間隔と空の期日は保存しない", () => {
    render(<ItemForm {...props} today={today} item={regular} />);
    for (const days of ["0", "3651", "1.5", "1e3"]) {
      change("購入間隔（日）", days);
      click("変更を保存");
      expect(screen.getByRole("alert")).toHaveTextContent("間隔");
    }
    change("購入間隔（日）", "1");
    change("次回購入日", "");
    click("変更を保存");
    expect(screen.getByRole("alert")).toHaveTextContent("次回購入日");
    click("キャンセル");
    expect(onCancel).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe("製品候補と購入の入力", () => {
  it("候補の製品、店、価格、リンクを編集できる", () => {
    render(<OfferForm {...props} offer={offer} />);
    change("商品URL", "javascript:alert(1)");
    click("候補を保存");
    expect(screen.getByRole("alert")).toHaveTextContent("URL");
    expect(onSave).not.toHaveBeenCalled();
    change("商品URL", "https://example.org");
    change("予定価格（円）", "0");
    change("製品名", " 洗剤A ");
    change("購入先", "店A");
    click("候補を保存");
    expect(onSave).toHaveBeenCalledWith({
      note: offer.note,
      url: "https://example.org/",
      amount: 0,
      product: "洗剤A",
      store: "店A",
    });
  });
  it("候補の店舗と製品を使い、予定価格は実績として転記しない", () => {
    render(
      <PurchaseForm {...props} today={today} item={regular} offer={offer} />,
    );
    expect(screen.getByText(/予定価格 300円/)).toBeInTheDocument();
    expect(screen.getByLabelText("購入金額（円）")).toHaveValue("");
    expect(screen.getByLabelText("購入店")).toHaveValue(offer.store);
    expect(screen.getByText(/2025年1月13日/)).toHaveTextContent(
      "7日ごと → 6日ごと",
    );
    click("購入を記録");
    expect(onSave).toHaveBeenCalledWith(
      {
        amount: null,
        date: today,
        store: offer.store,
        product: offer.product,
      },
      { kind: "pending" },
    );
  });
  it("未来、前回より前、不正な実績額を拒否し、未入力・同日・0円を区別する", () => {
    render(<PurchaseForm {...props} today={today} item={regular} />);
    expect(screen.getByText(/前回 271円/)).toBeInTheDocument();
    for (const date of ["", "2024-12-31", "2025-01-08"]) {
      change("購入日", date);
      click("購入を記録");
      expect(screen.getByRole("alert")).toHaveTextContent("購入日");
    }
    change("購入日", "2025-01-01");
    change("購入金額（円）", "-1");
    click("購入を記録");
    expect(onSave).not.toHaveBeenCalled();
    change("購入金額（円）", "0");
    click("購入を記録");
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 0, date: purchase.date }),
      { kind: "pending" },
    );
  });
  it("訂正対象は購入額と店だけ", () => {
    render(<CorrectionForm {...props} purchase={purchase} />);
    expect(screen.queryByLabelText("購入日")).toBeNull();
    change("購入金額（円）", "１２３");
    change("購入店", "別店");
    click("変更を保存");
    expect(onSave).toHaveBeenCalledWith({ amount: 123, store: "別店" });
  });
});
