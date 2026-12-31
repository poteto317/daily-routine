import Foundation

extension Checkout {
    /// 確認中は開いた時点の支出と名前を維持する。保存時には Review が最新の内容と照合する。
    struct Selection {
        let mode: Mode
        let adjustment: J?
        private var snapshot: J
        private(set) var day: Day?
        private(set) var date: String
        private(set) var amount: Int?
        private(set) var candidates = [J]()
        private(set) var ids: [String]?
        private(set) var automatic = false
        private(set) var needsConfirmation = false
        private var explicitSeparate = false
        var categoryID: String?

        init(_ mode: Mode, data: J, date: String, amount: Int?, categoryID: String? = "", adjustment: J? = nil) {
            self.mode = mode
            self.adjustment = adjustment
            self.date = date
            self.amount = amount
            self.categoryID = categoryID
            snapshot = ["budgetData": data["budgetData"], "budgetCategories": data["budgetCategories"],
                        "shoppingItems": data["shoppingItems"]]
            day = try? Checkout.day(snapshot, date: date)
            suggest()
        }

        var categories: [J] { day?.categories ?? Checkout.categories(snapshot) }
        var selected: [J] { candidates.filter { ids?.contains($0["id"].string ?? "") == true } }
        var needsCategory: Bool { adjustment == nil && (mode == .receipt || ids == []) }

        var review: Review? {
            guard !needsConfirmation, let day, let ids, !needsCategory || categoryID != nil else { return nil }
            if let adjustment {
                return Review(day: day, ids: [], intent: .adjust(adjustment, amount))
            }
            guard let amount, amount > 0 else { return nil }
            return Review(day: day, ids: ids, categoryID: needsCategory ? categoryID ?? "" : "",
                          intent: .post(mode, amount))
        }

        mutating func change(date: String, amount: Int?) {
            guard self.date != date || self.amount != amount else { return }
            if self.date != date { day = try? Checkout.day(snapshot, date: date) }
            self.date = date
            self.amount = amount
            suggest()
        }

        /// 保存時の競合で候補が変わっても、利用者の確認前に新しい会計を保存対象にしない。
        mutating func reload(_ data: J) {
            refresh(data, confirmed: false)
        }

        mutating func confirmLatest(_ data: J) {
            refresh(data, confirmed: true)
        }

        private mutating func refresh(_ data: J, confirmed: Bool) {
            var fresh = Selection(mode, data: data, date: date, amount: amount, categoryID: categoryID, adjustment: adjustment)
            let sameDay = day?.expenses == fresh.day?.expenses && day?.names == fresh.day?.names &&
                selected.allSatisfy { row in
                    let id = row["categoryId"].string ?? ""
                    return day?.category(id) == fresh.day?.category(id)
                }
            if explicitSeparate {
                fresh.select(nil)
            } else if sameDay && !needsConfirmation {
                fresh.ids = ids
                fresh.automatic = automatic
            }
            if !confirmed && (needsConfirmation || !sameDay) {
                fresh.needsConfirmation = true
                fresh.automatic = false
                fresh.ids = nil
            }
            if let categoryID, !categoryID.isEmpty {
                let prior = categories.first { $0["id"].string == categoryID }
                let latest = fresh.categories.first { $0["id"].string == categoryID }
                if prior == nil || prior?["name"] != latest?["name"] { fresh.categoryID = nil }
            }
            self = fresh
        }

        private mutating func suggest() {
            candidates = []
            automatic = false
            explicitSeparate = false
            ids = nil
            guard !needsConfirmation, let day else { return }
            if let adjustment {
                if adjustment["date"].string == date && adjustment["budget"] == "posted" { ids = [] }
                return
            }
            guard let amount else { return }
            let match = Checkout.matchExpenses(mode, day: day.expenses, amount: amount)
            candidates = match.candidates
            ids = match.suggested
            automatic = ids?.count == 1
        }

        mutating func select(_ id: String?) {
            guard !needsConfirmation else { return }
            automatic = false
            explicitSeparate = id == nil
            guard let id else { ids = []; return }
            guard let row = candidates.first(where: { $0["id"].string == id }) else { return }
            if mode == .purchase { ids = [id]; return }
            var values = ids ?? []
            if let index = values.firstIndex(of: id) {
                values.remove(at: index)
            } else {
                guard row["origin"] == "shopping" || !selected.contains(where: { $0["origin"] != "shopping" })
                else { return }
                values.append(id)
            }
            ids = values.isEmpty ? nil : values
        }
    }
}
