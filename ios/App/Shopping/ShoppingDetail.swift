import SwiftUI

struct ShoppingDetail: View {
    @Environment(DailyStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var actions = ShoppingActions()
    let id: String
    let kindChanged: (J) -> Void

    init(id: String, kindChanged: @escaping (J) -> Void = { _ in }) {
        self.id = id
        self.kindChanged = kindChanged
    }

    var body: some View {
        Group {
            if let items = try? ShoppingItems.read(store.data) {
                if let item = items.first(where: { $0.shoppingID == id }) {
                    details(item)
                } else {
                    ContentUnavailableView("品目がありません", systemImage: "basket",
                                           description: Text("一覧に戻って最新の内容を確認してください。"))
                }
            } else {
                ShoppingIssue(issue: .invalid).padding()
            }
        }
        .modifier(ShoppingOperations(actions: actions) { changed in
            actions.notice = "品目を更新しました。"
            kindChanged(changed)
        })
    }

    private func details(_ item: J) -> some View {
        let kind = item["kind"].string.flatMap(ShoppingKind.init) ?? .once
        let status = item["done"] == true ? "購入済み" : kind.title
        return DailyPage(item.shoppingName, systemImage: item["done"] == true ? "checkmark.circle.fill" : "basket.fill",
                         subtitle: status, tint: DailyTheme.teal) {
            if let notice = actions.notice { ShoppingNotice(message: notice) }
            DailySection("品目の詳細", systemImage: "list.bullet", tint: DailyTheme.teal) {
                if item["schedule"] != .null { ShoppingPlanLabel(schedule: item["schedule"]) }
                if let note = item["note"].string, !note.isEmpty {
                    Text(verbatim: note).fixedSize(horizontal: false, vertical: true)
                }
                ShoppingBuyButtons(item: item, actions: actions, onReopened: kindChanged)
                Button("品目を編集", systemImage: "pencil") {
                    store.refreshClock()
                    actions.open(.item(ShoppingItemDraft(item)))
                }
                .frame(minHeight: 44)
                .foregroundStyle(DailyTheme.blue)
                .accessibilityIdentifier("shopping.edit")
            }
            if kind == .wish || !item["offers"].items.isEmpty {
                ShoppingOffers(item: item, actions: actions)
            }
            ShoppingHistory(item: item, actions: actions)
            DeleteRecordButton(item.shoppingName, message: "この品目の製品候補と購入履歴もすべて削除します。家計簿の支出は残ります。") {
                try await store.edit { try ShoppingItems.remove(item, in: &$0) }
                dismiss()
            }
            .accessibilityIdentifier("shopping.delete")
        }
    }
}

private struct ShoppingOffers: View {
    @Environment(DailyStore.self) private var store
    @Environment(\.dynamicTypeSize) private var type
    let item: J
    let actions: ShoppingActions

    var body: some View {
        let offers = item["offers"].items
        DailySection("製品候補（\(offers.count)件）", systemImage: "rectangle.split.2x1", tint: DailyTheme.teal) {
            Button("候補を追加", systemImage: "plus") { actions.open(.offer(ProductDraft(item))) }
                .buttonStyle(.bordered).controlSize(.large).tint(DailyTheme.blue)
                .accessibilityIdentifier("shopping.offer.add")
            if offers.isEmpty {
                Text("気になる製品の価格や購入先を並べて比較できます。")
                    .font(.callout).foregroundStyle(Color.primary.opacity(0.78))
            } else {
                let column = type.isAccessibilitySize ? GridItem(.flexible()) : GridItem(.adaptive(minimum: 265), spacing: 12)
                LazyVGrid(columns: [column], alignment: .leading, spacing: 12) {
                    ForEach(Array(offers.enumerated()), id: \.element.shoppingID) { index, offer in
                        candidate(offer, number: index + 1).frame(maxHeight: .infinity, alignment: .topLeading)
                    }
                }
            }
        }
    }

    private func candidate(_ offer: J, number: Int) -> some View {
        let title = offer["product"].string ?? ""
        let target = "候補 \(number)・\(title)"
        return VStack(alignment: .leading, spacing: 10) {
            Text(verbatim: title).font(.headline).accessibilityAddTraits(.isHeader)
            if let shop = offer["store"].string, !shop.isEmpty {
                Label(shop, systemImage: "storefront").font(.subheadline)
            }
            VStack(alignment: .leading, spacing: 3) {
                Text("予定価格").font(.caption).foregroundStyle(Color.primary.opacity(0.8))
                Text(ShoppingLabels.amount(offer["amount"])).font(.title3.bold()).foregroundStyle(DailyTheme.teal)
            }
            .accessibilityElement(children: .combine)
            if let note = offer["note"].string, !note.isEmpty { Text(verbatim: note).font(.callout) }
            if let raw = offer["url"].string, let safe = ShoppingValidation.productLink(raw), !safe.isEmpty,
               let url = URL(string: safe), let host = url.host {
                Link(destination: url) {
                    Label("商品ページ（\(host)）", systemImage: "arrow.up.right.square")
                        .font(.callout).foregroundStyle(DailyTheme.blue).frame(minHeight: 44)
                }
                .accessibilityLabel("\(target)の商品ページ（\(host)）")
                .accessibilityIdentifier("shopping.offer.link")
            }
            if item["done"] != true {
                Button("この製品を買った") { actions.buy(item, offer: offer, store: store) }
                    .buttonStyle(.bordered).controlSize(.large).tint(DailyTheme.teal)
                    .accessibilityLabel("\(target)を買った")
                    .accessibilityIdentifier("shopping.offer.buy")
            }
            RecordActions {
                Button("編集", systemImage: "pencil") { actions.open(.offer(ProductDraft(item, offer: offer))) }
                    .frame(minHeight: 44).foregroundStyle(DailyTheme.blue)
                    .accessibilityLabel("\(target)を編集")
                    .accessibilityIdentifier("shopping.offer.edit")
                DeleteRecordButton(target, message: "選んだ候補だけを削除します。購入履歴と家計簿は変わりません。") {
                    try await store.edit { try ShoppingItems.removeOffer(offer, from: item, in: &$0) }
                }
                .accessibilityIdentifier("shopping.offer.delete")
            }
        }
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .background(DailyTheme.background, in: .rect(cornerRadius: 14))
    }
}

private struct ShoppingHistory: View {
    @Environment(DailyStore.self) private var store
    let item: J
    let actions: ShoppingActions

    var body: some View {
        let entries = item["purchases"].items
        DailySection("購入履歴（\(entries.count)件）", systemImage: "clock.arrow.circlepath") {
            let summary = Purchases.priceSummary(entries)
            if summary != .null { prices(summary) }
            if entries.isEmpty {
                Text("購入の記録はまだありません。").font(.callout).foregroundStyle(Color.primary.opacity(0.78))
            } else {
                LazyVStack(alignment: .leading, spacing: 10) {
                    ForEach(entries, id: \.shoppingID) { purchase in
                        ShoppingPurchaseLine(entry: purchase, showName: purchase["name"] != item["name"])
                        Button("金額・店を訂正", systemImage: "pencil") {
                            actions.open(.purchase(PurchaseDraft(item, data: store.data, today: store.today,
                                                                 purpose: .correct(purchase))))
                        }
                        .frame(minHeight: 44)
                        .foregroundStyle(DailyTheme.blue)
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityLabel("\(ShoppingLabels.date(purchase["date"]))、\(ShoppingLabels.amount(purchase["amount"]))の金額・店を訂正")
                        .accessibilityIdentifier("shopping.correct")
                        Divider()
                    }
                }
                Button("最新の購入を取り消す", systemImage: "arrow.uturn.backward") {
                    actions.open(.purchase(PurchaseDraft(item, data: store.data, today: store.today, purpose: .undoLatest)))
                }
                .frame(minHeight: 44)
                .foregroundStyle(DailyTheme.warm)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityIdentifier("shopping.undo")
            }
        }
    }

    private func prices(_ summary: J) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 16) { stats(summary) }.fixedSize()
                VStack(alignment: .leading, spacing: 12) { stats(summary) }
            }
            Text("金額を入力した購入 1 回あたりの価格です。0 円も含みます。")
                .font(.footnote).foregroundStyle(Color.primary.opacity(0.80))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(DailyTheme.teal.opacity(0.09), in: .rect(cornerRadius: 12))
    }

    @ViewBuilder private func stats(_ summary: J) -> some View {
        metric("直近", value: summary["latest"])
        metric("最安値", value: summary["min"])
        metric("平均", value: summary["average"])
    }

    private func metric(_ title: String, value: J) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.caption)
            Text(ShoppingLabels.amount(value)).font(.headline).foregroundStyle(DailyTheme.teal)
        }
        .accessibilityElement(children: .combine)
    }
}
