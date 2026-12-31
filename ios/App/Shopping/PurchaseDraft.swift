import Foundation

/// 確認の対象と購入 ID は編集開始時に固定し、金額または日付が変われば会計の候補を更新する。
struct PurchaseDraft: Identifiable {
    enum Purpose {
        case record(J?)
        case correct(J)
        case undoLatest
    }

    let id = UUID()
    let item: J
    let purpose: Purpose
    let previous: J?
    let offer: J?
    private(set) var date: String
    private var manualDate = false
    var amount: String {
        didSet { selection.change(date: date, amount: yen) }
    }
    var store: String
    var product: String
    var selection: Checkout.Selection

    init(_ item: J, data: J, today: String, purpose: Purpose = .record(nil)) {
        self.item = item
        self.purpose = purpose
        let prior: J?
        let source: J?
        let paid: Int?
        switch purpose {
        case .record(let candidate):
            prior = nil
            source = candidate
            paid = nil
        case .correct(let purchase):
            prior = purchase
            source = nil
            paid = purchase["amount"].int
        case .undoLatest:
            prior = item["purchases"].items.first
            source = nil
            paid = nil
        }
        previous = prior
        offer = source
        date = prior?["date"].string ?? today
        store = (prior ?? source)?["store"].string ?? ""
        product = (prior ?? source)?["product"].string ?? ""
        amount = paid.map(String.init) ?? ""
        selection = Checkout.Selection(.purchase, data: data, date: date, amount: paid,
                                       adjustment: prior?["budget"] == "posted" ? prior : nil)
    }

    var isUndo: Bool {
        if case .undoLatest = purpose { return true }
        return false
    }

    var yen: Int? { isUndo ? nil : ShoppingInput.parseYen(amount)?.int }
    var lastDate: String? { item["purchases"].items.first?["date"].string }

    var needsReview: Bool {
        if previous?["budget"] == "posted" { return true }
        return (previous == nil || previous?["budget"] == "pending") && (yen ?? 0) > 0
    }

    var isDirty: Bool {
        if isUndo { return false }
        let source = previous ?? offer
        return manualDate || store != source?["store"].string ?? "" || product != source?["product"].string ?? ""
            || amount != previous?["amount"].int.map(String.init) ?? ""
    }

    mutating func pickDate(_ day: String) {
        guard previous == nil else { return }
        manualDate = true
        date = day
        selection.change(date: day, amount: yen)
    }

    mutating func refreshToday(_ today: String) {
        guard previous == nil, !manualDate else { return }
        date = today
        selection.change(date: today, amount: yen)
    }

    func issue(today: String) -> ShoppingError? {
        guard isUndo || ShoppingInput.parseYen(amount) != nil else { return .amount }
        if previous == nil {
            guard JST.date(date) != nil, date <= today, lastDate.map({ date >= $0 }) ?? true else { return .date }
        }
        return nil
    }

    func canSave(today: String) -> Bool {
        guard issue(today: today) == nil else { return false }
        return !needsReview || (selection.date == date && selection.amount == yen && selection.review != nil)
    }

    /// 保存待ちの間に日付や候補が切り替わっても、確認した購入だけを反映する。
    func verifySubmission(current: PurchaseDraft, today: String) throws {
        guard id == current.id else { throw ShoppingError.changed }
        guard date == current.date, previous != nil || manualDate || date == today
        else { throw ShoppingError.dayChanged }
        guard amount == current.amount, store == current.store, product == current.product,
              selection.ids == current.selection.ids, selection.categoryID == current.selection.categoryID,
              selection.needsConfirmation == current.selection.needsConfirmation else { throw ShoppingError.changed }
    }

    private func change() throws -> Purchases.Change {
        switch purpose {
        case .record(let offer):
            if let offer, !item["offers"].items.contains(offer) { throw ShoppingError.changed }
            return .record(id: "purchase-" + id.uuidString, date: date, product: product, store: store, amount: yen)
        case .correct(let purchase):
            guard item["purchases"].items.contains(purchase) else { throw ShoppingError.changed }
            return .correct(id: purchase.shoppingID, store: store, amount: yen)
        case .undoLatest:
            return .undoLatest
        }
    }

    @discardableResult
    mutating func save(in data: inout J, today: String) throws -> J {
        if let issue = issue(today: today) { throw issue }
        guard canSave(today: today) else { throw BudgetError.changed }
        do {
            return try Purchases.apply(change(), to: item, review: needsReview ? selection.review : nil,
                                       in: &data, today: today)
        } catch let error as BudgetError {
            if error == .changed || error == .category {
                // 支出が差し替わった場合は、ExpenseMatches で明示的に再確認するまで決定しない。
                selection.reload(data)
            }
            throw error
        }
    }
}
