import Foundation

enum Purchases {
    /// 個々の金額が安全な整数でも、合計は Int の上限を超えうる。平均だけを 1 円単位で四捨五入する。
    static func priceSummary(_ purchases: [J]) -> J {
        let amounts = purchases.compactMap { BudgetValidation.safeYen($0["amount"]) }
        guard let latest = amounts.first, let minimum = amounts.min() else { return .null }
        var mean = amounts.reduce(Decimal.zero) { $0 + Decimal($1) } / Decimal(amounts.count)
        var rounded = Decimal.zero
        NSDecimalRound(&rounded, &mean, 0, .plain)
        return ["latest": .int(latest), "min": .int(minimum), "average": .int(NSDecimalNumber(decimal: rounded).intValue)]
    }
}

extension Purchases {
    enum Change {
        case record(id: String, date: String, product: String, store: String, amount: Int?)
        case correct(id: String, store: String, amount: Int?)
        case undoLatest
    }

    @discardableResult
    static func apply(_ change: Change, to item: J, review: Checkout.Review? = nil,
                      in data: inout J, today: String, now: Date = Date()) throws -> J {
        try ShoppingItems.update(item, in: &data, now: now) { next, copy in
            var history = item["purchases"].items
            switch change {
            case let .record(id, date, product, store, amount):
                guard item["done"] == false else { throw ShoppingError.changed }
                let purchase = try makePurchase(item, id: id, date: date, product: product, store: store,
                                                amount: amount, today: today)
                guard let saved = try Checkout.applyPurchase(before: nil, after: purchase, review: review,
                                                             to: &copy, now: now) else { throw ShoppingError.invalid }
                next["done"] = .bool(item["kind"] != "repeat")
                next["schedule"] = saved["after"]
                history.insert(saved, at: 0)

            case let .correct(id, store, amount):
                guard let index = history.firstIndex(where: { $0.shoppingID == id }) else { throw ShoppingError.changed }
                let original = history[index]
                var edited = original
                edited["amount"] = amount.map(J.int) ?? .null
                edited["store"] = .string(ShoppingInput.trim(store))
                guard let saved = try Checkout.applyPurchase(before: original, after: edited, review: review,
                                                             to: &copy, now: now) else { throw ShoppingError.invalid }
                history[index] = saved

            case .undoLatest:
                guard let latest = history.first else { throw ShoppingError.changed }
                try Checkout.applyPurchase(before: latest, after: nil, review: review, to: &copy, now: now)
                if let restored = restoredSchedule(item) { next["schedule"] = restored }
                history.removeFirst()
                next["done"] = false
            }
            next["purchases"] = .array(history)
        }
    }

    private static func makePurchase(_ item: J, id: String, date: String, product: String, store: String,
                                     amount: Int?, today: String) throws -> J {
        let previous = item["purchases"].items.first?["date"].string
        guard JST.date(date) != nil, JST.date(today) != nil, date <= today, previous.map({ date >= $0 }) ?? true
        else { throw ShoppingError.date }
        let before = item["schedule"]
        let after: J = before == .null ? .null : try ShoppingSchedule.afterPurchase(before, date: date, previousDate: previous)
        return [
            "id": .string(id), "name": item["name"], "kind": item["kind"], "date": .string(date),
            "product": .string(ShoppingInput.trim(product)), "store": .string(ShoppingInput.trim(store)),
            "amount": amount.map(J.int) ?? .null, "before": before, "after": after,
        ]
    }

    /// 手動編集や見送りの後は現在の予定を残す。未知の属性は今の値を優先する。
    static func restoredSchedule(_ item: J) -> J? {
        let current = item["schedule"]
        guard current != .null, let latest = item["purchases"].items.first, latest["after"] != .null else { return nil }
        let keys = ["days", "due", "automatic", "deferred"]
        guard keys.allSatisfy({ current[$0] == latest["after"][$0] }) else { return nil }
        var restored = latest["before"]
        for (key, value) in current.fields where !keys.contains(key) { restored[key] = value }
        return restored
    }
}
