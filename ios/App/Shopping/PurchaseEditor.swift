import SwiftUI

struct PurchaseEditor: View {
    @Environment(DailyStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var draft: PurchaseDraft
    @State private var cancelling = false
    @State private var issue: String?
    private let saved: (String) -> Void

    init(draft: PurchaseDraft, saved: @escaping (String) -> Void) {
        _draft = State(initialValue: draft)
        self.saved = saved
    }

    var body: some View {
        Group {
            if draft.isUndo {
                undoForm
            } else {
                let correcting = draft.previous != nil
                let title = correcting ? (typeSize.isAccessibilitySize ? "購入の訂正" : "金額・店を訂正") : "購入を記録"
                RecordEditor(title, isDirty: draft.isDirty,
                             canSave: draft.canSave(today: store.today) && (!correcting || draft.isDirty),
                             save: { [confirmed = draft] in try await save(confirmed) }) {
                    payment
                    if !correcting { purchaseDate }
                    if draft.issue(today: store.today) == nil { budget }
                }
            }
        }
        .onChange(of: store.today) { draft.refreshToday(store.today) }
    }

    private var payment: some View {
        Section {
            if let previous = draft.previous {
                ShoppingPurchaseLine(entry: previous)
            } else if let offer = draft.offer, offer["amount"].int != nil {
                Text("予定価格 \(ShoppingLabels.amount(offer["amount"]))")
                    .font(.callout).foregroundStyle(DailyTheme.teal)
            } else if let last = draft.item["purchases"].items.first, last["amount"].int != nil {
                Text("前回 \(ShoppingLabels.amount(last["amount"]))")
                    .font(.callout).foregroundStyle(DailyTheme.teal)
            }
            ShoppingField(title: "購入金額（円・任意）", hint: "実際に支払った金額", text: $draft.amount,
                          identifier: "shopping.purchase.amount", keyboard: .numberPad)
            if draft.issue(today: store.today) == .amount { ShoppingIssue(issue: .amount) }
            ShoppingField(title: "購入店（任意）", hint: "店名やサイト名", text: $draft.store,
                          identifier: "shopping.purchase.store")
            if draft.previous == nil {
                ShoppingField(title: "製品名（任意）", hint: "品番や銘柄など", text: $draft.product,
                              identifier: "shopping.purchase.product")
            }
        } header: {
            BudgetFormHeading(draft.item.shoppingName)
        }
    }

    private var purchaseDate: some View {
        let today = JST.date(store.today) ?? Date()
        let earliest = draft.lastDate.flatMap(JST.date) ?? JST.date("0001-01-01") ?? .distantPast
        return Section(header: BudgetFormHeading("購入日")) {
            RecordDatePicker("購入日", day: Binding(get: { draft.date }, set: { draft.pickDate($0) }),
                             range: min(earliest, today)...today)
            if draft.issue(today: store.today) == .date {
                ShoppingIssue(issue: .date)
            } else if draft.item["schedule"] != .null,
                      let next = try? ShoppingSchedule.afterPurchase(draft.item["schedule"], date: draft.date,
                                                                    previousDate: draft.lastDate) {
                ShoppingPlanLabel(schedule: next, previous: draft.item["schedule"])
                    .foregroundStyle(DailyTheme.teal)
            }
        }
    }

    @ViewBuilder private var budget: some View {
        if draft.needsReview {
            ExpenseMatches(selection: $draft.selection)
        } else {
            Section(header: BudgetFormHeading("家計簿への反映")) {
                if let previous = draft.previous, previous.fields["budget"] == nil {
                    Text("家計簿の自動連携対象外です。購入履歴だけを変更します。")
                } else if draft.isUndo {
                    Text("家計簿に登録していない購入です。支出は変わりません。")
                } else {
                    Text("金額が空欄か 0 円の間は支出を作りません。後から購入履歴で金額を入力できます。")
                }
            }
            .font(.callout)
        }
    }

    private var undoForm: some View {
        NavigationStack {
            Form {
                Section(header: BudgetFormHeading("最新の購入を取り消しますか？")) {
                    if let latest = draft.previous { ShoppingPurchaseLine(entry: latest, showName: true) }
                    if let prior = Purchases.restoredSchedule(draft.item) {
                        Text("購入前の予定に戻します。")
                        ShoppingPlanLabel(schedule: prior)
                    } else if draft.item["schedule"] != .null {
                        Text("購入後に変更した予定はそのまま残します。")
                    } else if draft.item["done"] == true {
                        Text("品目を未購入に戻します。")
                    }
                }
                budget
                Section {
                    Button(role: .destructive, action: undo) {
                        if cancelling {
                            ProgressView().accessibilityLabel("取消中")
                        } else {
                            Label("購入を取り消す", systemImage: "arrow.uturn.backward")
                                .frame(minHeight: 44)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    .accessibilityIdentifier("shopping.undo.confirm")
                    .disabled(!draft.canSave(today: store.today))
                }
            }
            .disabled(cancelling)
            .navigationTitle("購入の取消")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("戻る") { dismiss() }.disabled(cancelling).keyboardShortcut(.cancelAction)
                }
            }
            .alert("取り消せませんでした", isPresented: .init(
                get: { issue != nil }, set: { if !$0 { issue = nil } }
            )) {
                Button("閉じる", role: .cancel) {}
            } message: { Text(issue ?? "") }
        }
        .interactiveDismissDisabled(cancelling)
    }

    private func undo() {
        guard !cancelling, issue == nil, draft.canSave(today: store.today) else { return }
        cancelling = true
        let confirmed = draft
        Task {
            defer { cancelling = false }
            do {
                try await save(confirmed)
                dismiss()
            } catch {
                issue = (error as? LocalizedError)?.errorDescription ?? "記録を確認してください。"
            }
        }
    }

    private func save(_ confirmed: PurchaseDraft) async throws {
        saved(try await Self.submit(confirmed, to: store, form: $draft))
    }

    static func submit(_ confirmed: PurchaseDraft, to store: DailyStore, form: Binding<PurchaseDraft>,
                       now: () -> Date = Date.init) async throws -> String {
        var pending = confirmed
        var notice = ""
        do {
            try await store.edit { data in
                // ほかの書き込みを待ち終えた時点で、日付と画面を照合してから確定する。
                store.refreshClock(now())
                try confirmed.verifySubmission(current: form.wrappedValue, today: store.today)
                let item = try pending.save(in: &data, today: store.today)
                notice = ShoppingLabels.purchaseNotice(confirmed, saved: item)
            }
        } catch {
            if form.wrappedValue.id == confirmed.id {
                if let budget = error as? BudgetError, budget == .changed || budget == .category {
                    // 保存用のコピーで検出した競合を、入力を保ったまま実際の確認画面にも反映する。
                    form.wrappedValue.selection = pending.selection
                }
                form.wrappedValue.refreshToday(store.today)
            }
            throw error
        }
        return notice
    }
}
