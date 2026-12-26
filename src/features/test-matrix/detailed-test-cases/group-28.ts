import type { DetailTestCaseMap } from "./types";

export const DETAILED_TEST_CASES_GROUP_28: DetailTestCaseMap = {
  "28-1": [
    {
      id: "28-1-1",
      scenario:
        "未完了のTodoがある状態で、初めて買い物リストを開く。品名だけで追加してから購入する",
      expected:
        "空の状態から品名だけで追加できる。購入しても既存のTodoの内容や完了状態は変わらない",
      pc: "unchecked",
      sp: "unchecked",
      note: "",
    },
  ],
  "28-2": [
    {
      id: "28-2-1",
      scenario:
        "14日ごとで今日が購入日の品目を追加する。ホームを確認して買い物リストを開き直し、「まだ必要ない」を押す",
      expected:
        "ホームには提案が出ない。見送り後は17日間隔で次回は3日後。その日まで再提案しない",
      pc: "unchecked",
      sp: "unchecked",
      note: "",
    },
  ],
  "28-3": [
    {
      id: "28-3-1",
      scenario:
        "14日ごとの品目で、初回の10日後にもう一度購入する。次に自動調整を切り、間隔と次回購入日を指定する",
      expected:
        "2回目の購入で12日ごとに変わる。自動調整を切ると購入や見送りで間隔は変わらない",
      pc: "unchecked",
      sp: "unchecked",
      note: "",
    },
  ],
  "28-4": [
    {
      id: "28-4-1",
      scenario:
        "2つの製品候補に購入先、予定価格、商品URLを入れ、1つを選んで「この製品を買った」を押す",
      expected:
        "製品名と購入先を引き継ぎ、予定価格を参考表示する。実際の購入金額は空欄から入力できる",
      pc: "unchecked",
      sp: "unchecked",
      note: "",
    },
  ],
  "28-5": [
    {
      id: "28-5-1",
      scenario:
        "金額を未入力、0円、400円で記録し、最後の金額を300円に訂正する。再読み込み後に最新の記録を取り消す",
      expected:
        "訂正後は直近300円、最安値0円、平均150円。取り消すと0円と未入力だけが残る。家計簿に支出は増えない",
      pc: "unchecked",
      sp: "unchecked",
      note: "",
    },
  ],
};
