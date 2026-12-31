import SwiftUI

enum ShoppingLabels {
    static func date(_ day: J) -> String {
        guard let key = day.string, JST.date(key) != nil else { return "" }
        return "\(key.prefix(4))年" + BudgetDate.label(key)
    }

    static func amount(_ value: J) -> String {
        guard let amount = BudgetValidation.safeYen(value) else { return "金額未入力" }
        return BudgetMoney.yen(Decimal(amount))
    }

    static func purchaseNotice(_ draft: PurchaseDraft, saved item: J) -> String {
        if draft.isUndo { return "最新の購入を取り消しました。" }
        var notice = draft.previous == nil ? "購入を記録しました。" : "購入履歴を訂正しました。"
        if draft.needsReview && draft.selection.adjustment == nil {
            notice += draft.selection.ids == [] ? "購入日に支出を 1 件登録しました。" : "登録済みの会計にまとめました。"
        }
        let next = item["schedule"]
        if draft.previous == nil, next != .null {
            notice += "\n次回 \(date(next["due"])) ・ \(interval(next, previous: draft.item["schedule"]))"
        }
        return notice
    }

    static func timing(_ schedule: J, today: String) -> String {
        guard let due = schedule["due"].string, let days = ShoppingSchedule.daysBetween(today, due) else { return "" }
        switch days {
        case ..<0: return "\(-days)日経過"
        case 0: return "今日"
        case 1: return "明日"
        default: return "あと\(days)日"
        }
    }

    static func interval(_ schedule: J, previous: J? = nil) -> String {
        guard let days = schedule["days"].int else { return "" }
        if let old = previous?["days"].int, old != days { return "\(old)日ごと → \(days)日ごと" }
        return "\(days)日ごと"
    }
}

struct ShoppingPlanLabel: View {
    let schedule: J
    var previous: J?

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("次回 \(ShoppingLabels.date(schedule["due"]))")
                .font(.headline)
            let mode = schedule["automatic"] == true ? "自動調整" : "固定"
            let deferred = schedule["deferred"] == true ? " ・ 見送り中" : ""
            Text(ShoppingLabels.interval(schedule, previous: previous) + " ・ " + mode + deferred)
                .font(.subheadline)
        }
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityElement(children: .combine)
    }
}

struct ShoppingPurchaseLine: View {
    let entry: J
    var showName = false

    var body: some View {
        let details = [entry["product"].string, entry["store"].string].compactMap { $0 }.filter { !$0.isEmpty }
        VStack(alignment: .leading, spacing: 5) {
            if showName { Text(verbatim: entry.shoppingName).font(.headline) }
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 10) { date; Spacer(); amount }.fixedSize(horizontal: true, vertical: false)
                VStack(alignment: .leading, spacing: 5) { date; amount }
            }
            if !details.isEmpty {
                Text(verbatim: details.joined(separator: " ・ "))
                    .font(.subheadline).foregroundStyle(Color.primary.opacity(0.82))
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityElement(children: .combine)
    }

    private var date: some View {
        Text(ShoppingLabels.date(entry["date"])).font(.subheadline).foregroundStyle(Color.primary.opacity(0.82))
    }

    private var amount: some View {
        Text(ShoppingLabels.amount(entry["amount"])).font(.headline.monospacedDigit()).foregroundStyle(DailyTheme.teal)
    }
}
