import SwiftUI

enum ShoppingSheet: Identifiable {
    case item(ShoppingItemDraft)
    case offer(ProductDraft)
    case purchase(PurchaseDraft)

    var id: String {
        switch self {
        case .item(let value): "item-" + value.id
        case .offer(let value): "offer-" + value.id
        case .purchase(let value): "purchase-" + value.id.uuidString
        }
    }
}

@MainActor @Observable
final class ShoppingActions {
    var sheet: ShoppingSheet?
    var notice: String?
    var failure: String?
    private(set) var busyID: String?

    func open(_ editor: ShoppingSheet) {
        guard sheet == nil, busyID == nil else { return }
        notice = nil
        sheet = editor
    }

    func buy(_ item: J, offer: J? = nil, store: DailyStore) {
        store.refreshClock()
        open(.purchase(PurchaseDraft(item, data: store.data, today: store.today, purpose: .record(offer))))
    }

    func run(_ item: J, store: DailyStore, onReopened: @escaping (J) -> Void = { _ in }) {
        guard busyID == nil, sheet == nil, store.isCurrent else { return }
        busyID = item.shoppingID
        notice = nil
        let reopen = item["done"] == true
        Task {
            defer { busyID = nil }
            do {
                var result: J?
                try await store.edit { data in
                    store.refreshClock()
                    result = reopen
                        ? try ShoppingItems.reopen(item, in: &data)
                        : try ShoppingItems.snooze(item, today: store.today, in: &data)
                }
                guard store.isCurrent, let result else { return }
                let name = result.shoppingName
                if reopen {
                    notice = "\(name)を一覧に戻しました。"
                    onReopened(result)
                } else {
                    let next = result["schedule"]
                    let interval = ShoppingLabels.interval(next, previous: item["schedule"])
                    notice = "\(name)を見送りました。次回 \(ShoppingLabels.date(next["due"])) ・ \(interval)"
                }
            } catch {
                failure = (error as? LocalizedError)?.errorDescription ?? "買い物の記録を確認してください。"
            }
        }
    }
}

struct ShoppingOperations: ViewModifier {
    @Environment(DailyStore.self) private var store
    @Bindable var actions: ShoppingActions
    let savedItem: (J) -> Void
    @State private var result: J?

    func body(content: Content) -> some View {
        content
            .disabled(actions.busyID != nil || !store.isCurrent)
            .sheet(item: $actions.sheet, onDismiss: finish) { editor in
                switch editor {
                case .item(let draft):
                    ShoppingItemEditor(draft: draft) { item in
                        if draft.original?["kind"] == item["kind"] {
                            actions.notice = "品目を更新しました。"
                        } else {
                            result = item
                        }
                    }
                case .offer(let draft):
                    ProductEditor(draft: draft)
                case .purchase(let draft):
                    PurchaseEditor(draft: draft) { actions.notice = $0 }
                }
            }
            .alert("保存できませんでした", isPresented: Binding(
                get: { actions.failure != nil }, set: { if !$0 { actions.failure = nil } }
            )) {
                Button("閉じる", role: .cancel) {}
            } message: { Text(actions.failure ?? "") }
            .onChange(of: store.isCurrent) { if !store.isCurrent { actions.sheet = nil } }
    }

    private func finish() {
        guard let item = result, store.isCurrent else { return }
        result = nil
        savedItem(item)
    }
}

struct ShoppingBuyButtons: View {
    @Environment(DailyStore.self) private var store
    let item: J
    let actions: ShoppingActions
    var onReopened: (J) -> Void = { _ in }

    var body: some View {
        if actions.busyID == item.shoppingID {
            ProgressView("保存中").frame(minHeight: 44)
        } else {
            RecordActions {
                if item["done"] == true {
                    Button("もう一度買う", systemImage: "arrow.clockwise") {
                        actions.run(item, store: store, onReopened: onReopened)
                    }
                        .buttonStyle(.bordered)
                        .accessibilityIdentifier("shopping.reopen")
                } else {
                    Button("買った", systemImage: "checkmark") { actions.buy(item, store: store) }
                        .buttonStyle(.borderedProminent)
                        .foregroundStyle(DailyTheme.surface)
                        .accessibilityLabel("\(item.shoppingName)を買った")
                        .accessibilityIdentifier("shopping.buy")
                    if ShoppingSchedule.isSuggested(item["schedule"], today: store.today) {
                        Button("まだ必要ない") { actions.run(item, store: store) }
                            .buttonStyle(.bordered)
                            .accessibilityLabel("\(item.shoppingName)はまだ必要ない")
                            .accessibilityIdentifier("shopping.snooze")
                    }
                }
            }
            .tint(DailyTheme.teal)
            .fixedSize(horizontal: false, vertical: true)
        }
    }
}

struct ShoppingNotice: View {
    let message: String

    var body: some View {
        Label(message, systemImage: "checkmark.circle.fill")
            .font(.callout)
            .foregroundStyle(DailyTheme.teal)
            .fixedSize(horizontal: false, vertical: true)
            .accessibilityIdentifier("shopping.notice")
    }
}
