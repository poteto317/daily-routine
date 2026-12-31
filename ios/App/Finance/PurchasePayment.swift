import Foundation

extension Checkout {
    /// 同じ store.edit の中で、戻り値を購入履歴に反映する。nil は購入の取り消し。
    @discardableResult
    static func applyPurchase(before: J?, after: J?, review: Review?, to data: inout J,
                              now: Date = Date()) throws -> J? {
        guard let target = before ?? after, let id = target["id"].string,
              !id.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              let date = target["date"].string, JST.date(date) != nil else { throw Payload.Invalid() }
        if let after {
            guard after["id"].string == id, after["date"].string == date,
                  let value = after.fields["amount"], value == .null || BudgetValidation.safeYen(value) != nil
            else { throw Payload.Invalid() }
        }
        if let before {
            switch before.fields["budget"] {
            case "posted":
                guard let review, review.ids.isEmpty, review.day.date == date else { throw BudgetError.changed }
                return try adjust(before, after: after, review: review, in: &data)
            case "pending": break
            case nil:
                // 連携前の履歴に金額を追記しても、家計簿には新規登録しない。
                var historical = after
                historical?.fields["budget"] = nil
                return historical
            default: throw Payload.Invalid()
            }
        }
        guard var next = after else { return nil }
        guard let amount = next["amount"].int, amount > 0 else {
            next["budget"] = "pending"
            return next
        }
        guard let review, review.day.date == date else { throw BudgetError.changed }
        let rows = try review.selected(.purchase, amount: amount, in: data, excluding: id)
        var expense = rows.first ?? Expenses.make(date: date, amount: amount, origin: "shopping",
                                                  categoryID: review.categoryID, now: now)
        expense["purchaseLinks"].items.append(["purchaseId": .string(id), "date": .string(date), "amount": .int(amount)])
        replace(rows, with: expense, date: date, in: &data)
        next["budget"] = "posted"
        return next
    }

    private static func adjust(_ before: J, after: J?, review: Review, in data: inout J) throws -> J? {
        if let intent = review.intent, intent != .adjust(before, after?["amount"].int) { throw BudgetError.changed }
        let day = try review.confirmed(data)
        var next = after
        next?["budget"] = "posted"
        guard before["amount"] != next?["amount"] else { return next }
        guard let old = day.linkedExpense(before) else {
            // 片側だけの復元で既に不一致なら、値を戻しただけで過去の支出と再連携しない。
            // 家計簿の支払額・割当は維持し、購入側を自動連携の対象から外す。
            if let candidate = next, day.linkedExpense(candidate) != nil { next?.fields["budget"] = nil }
            return next
        }
        let amount = next?["amount"].int ?? 0
        let single = old["origin"] == "shopping"
        if amount == 0 { next?["budget"] = "pending" }
        if single && amount == 0 {
            replace([old], with: nil, date: day.date, in: &data)
        } else {
            // レシート・旧支出の合計とカテゴリは変更しない。確定済みの割当だけを差し替える。
            var expense = old
            expense["purchaseLinks"] = .array(old["purchaseLinks"].items.compactMap { link -> J? in
                guard link["purchaseId"] == before["id"] else { return link }
                guard amount > 0 else { return nil }
                var updated = link
                updated["amount"] = .int(amount)
                return updated
            })
            if single { expense["amount"] = .int(amount) }
            replace([old], with: expense, date: day.date, in: &data)
        }
        return next
    }
}
