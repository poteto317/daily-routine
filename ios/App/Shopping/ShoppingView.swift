import SwiftUI

struct ShoppingView: View {
    @Environment(DailyStore.self) private var store

    var body: some View {
        ShoppingHome().id(store.sessionID)
    }
}

private enum ShoppingTab: String, CaseIterable {
    case now, recurring = "repeat", wish, history

    init(kind: String?) {
        switch kind {
        case "repeat": self = .recurring
        case "wish": self = .wish
        default: self = .now
        }
    }

    var title: String {
        switch self {
        case .now: "買うもの"
        case .recurring: "繰り返し"
        case .wish: "いつか買う"
        case .history: "購入履歴"
        }
    }

    var symbol: String {
        switch self {
        case .now: "basket"
        case .recurring: "repeat"
        case .wish: "heart"
        case .history: "clock.arrow.circlepath"
        }
    }

    var initial: ShoppingKind {
        switch self {
        case .recurring: .recurring
        case .wish: .wish
        default: .once
        }
    }
}

private struct ShoppingHome: View {
    @Environment(DailyStore.self) private var store
    @Environment(\.horizontalSizeClass) private var width
    @Environment(\.dynamicTypeSize) private var type
    @State private var actions = ShoppingActions()
    @State private var tab = ShoppingTab.now
    @State private var detailID: String?

    var body: some View {
        DailyPage("買い物リスト", systemImage: "basket.fill", subtitle: BudgetDate.label(store.today), tint: DailyTheme.teal) {
            if let list = try? ShoppingList(store.data, today: store.today) {
                tabs
                RecordActions {
                    Button("品目を追加", systemImage: "plus") {
                        store.refreshClock()
                        actions.open(.item(ShoppingItemDraft(kind: tab.initial)))
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(DailyTheme.blue)
                    .foregroundStyle(DailyTheme.surface)
                    .accessibilityIdentifier("shopping.add")
                    if let notice = actions.notice { ShoppingNotice(message: notice) }
                }
                content(list)
            } else {
                ShoppingIssue(issue: .invalid)
            }
        }
        .navigationDestination(item: $detailID) { id in
            ShoppingDetail(id: id) { updated in
                tab = ShoppingTab(kind: updated["kind"].string)
            }
        }
        .modifier(ShoppingOperations(actions: actions) { added in
            tab = ShoppingTab(kind: added["kind"].string)
            actions.notice = "\(added.shoppingName)を追加しました。"
            if tab == .wish { detailID = added.shoppingID }
        })
    }

    private var tabs: some View {
        let count = type.isAccessibilitySize ? 1 : width == .regular && type <= .xLarge ? 4 : 2
        return LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: count), spacing: 8) {
            ForEach(ShoppingTab.allCases, id: \.self) { choice in
                let selected = choice == tab
                Button {
                    actions.notice = nil
                    tab = choice
                } label: {
                    Label(choice.title, systemImage: choice.symbol)
                        .font(.subheadline.weight(.semibold))
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, minHeight: 48)
                        .padding(.horizontal, 6)
                        .foregroundStyle(selected ? DailyTheme.blue : Color.primary)
                        .background(selected ? DailyTheme.blue.opacity(0.13) : DailyTheme.surface, in: .rect(cornerRadius: 13))
                        .overlay {
                            RoundedRectangle(cornerRadius: 13)
                                .strokeBorder(selected ? DailyTheme.blue : DailyTheme.outline, lineWidth: selected ? 1.5 : 1)
                        }
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(selected ? .isSelected : [])
                .accessibilityIdentifier("shopping.tab." + choice.rawValue)
            }
        }
    }

    @ViewBuilder private func content(_ list: ShoppingList) -> some View {
        switch tab {
        case .now:
            if list.once.isEmpty && list.suggested.isEmpty {
                empty(list.recurring.isEmpty ? "「品目を追加」から、買いたいものを登録してください。"
                      : "次の買い時が近づくと、ここに表示されます。「繰り返し」から早めに購入できます。")
            }
            group("そろそろ買い時", items: list.suggested, symbol: "clock.fill", tint: DailyTheme.warm)
            group("今回買うもの", items: list.once, symbol: "basket", tint: DailyTheme.teal)
        case .recurring:
            if list.recurring.isEmpty {
                empty("日用品の購入間隔を登録すると、次回購入日の少し前から「買うもの」に表示されます。")
            }
            group("次回購入日が近い順", items: list.recurring, symbol: tab.symbol, tint: DailyTheme.teal)
        case .wish:
            if list.wishes.isEmpty { empty("欲しいものを登録して、製品ごとの価格や購入先を比較できます。") }
            group("欲しいもの", items: list.wishes, symbol: tab.symbol, tint: DailyTheme.teal)
        case .history:
            let history = list.history
            if history.isEmpty {
                empty("「買った」で記録した品目を、購入日の新しい順に表示します。")
            } else {
                DailySection("購入履歴（\(history.count)件）", systemImage: tab.symbol) {
                    LazyVStack(alignment: .leading, spacing: 12) {
                        ForEach(history) { line in
                            detailButton(line.itemID) { ShoppingPurchaseLine(entry: line.purchase, showName: true) }
                            if line.id != history.last?.id { Divider() }
                        }
                    }
                }
            }
        }
    }

    private func empty(_ hint: String) -> some View {
        DailySection("\(tab.title)はまだありません", systemImage: tab.symbol, tint: DailyTheme.teal) {
            Text(hint).font(.callout).foregroundStyle(Color.primary.opacity(0.78))
        }
    }

    @ViewBuilder private func group(_ title: String, items: [J], symbol: String, tint: Color) -> some View {
        if !items.isEmpty {
            DailySection("\(title)（\(items.count)件）", systemImage: symbol, tint: tint) {
                LazyVStack(alignment: .leading, spacing: 12) {
                    ForEach(items, id: \.shoppingID) { item in
                        let layout = width == .regular && !type.isAccessibilitySize
                            ? AnyLayout(HStackLayout(spacing: 12)) : AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
                        layout {
                            detailButton(item.shoppingID) { ShoppingSummary(item: item, today: store.today) }
                            if item["kind"] != "wish" { ShoppingBuyButtons(item: item, actions: actions) }
                        }
                        if item.shoppingID != items.last?.shoppingID { Divider() }
                    }
                }
            }
        }
    }

    private func detailButton<V: View>(_ id: String, @ViewBuilder label: () -> V) -> some View {
        Button {
            actions.notice = nil
            detailID = id
        } label: {
            HStack(spacing: 8) {
                label().frame(maxWidth: .infinity, alignment: .leading)
                Image(systemName: "chevron.right").foregroundStyle(.secondary).accessibilityHidden(true)
            }
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityHint("品目の詳細を開きます")
        .accessibilityIdentifier("shopping.detail")
    }
}

private struct ShoppingSummary: View {
    let item: J
    let today: String

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(verbatim: item.shoppingName).font(.headline).foregroundStyle(Color.primary)
            if item["schedule"] != .null {
                let schedule = item["schedule"]
                if ShoppingSchedule.isSuggested(schedule, today: today) {
                    Label(ShoppingLabels.timing(schedule, today: today), systemImage: "clock")
                        .font(.subheadline.weight(.semibold)).foregroundStyle(DailyTheme.warm)
                }
                Text(ShoppingLabels.date(schedule["due"]))
                    .fixedSize(horizontal: false, vertical: true)
                let mode = schedule["automatic"] == true ? "自動調整" : "固定"
                Text(ShoppingLabels.interval(schedule) + " ・ " + mode + (schedule["deferred"] == true ? " ・ 見送り中" : ""))
            }
            if item["kind"] == "wish" {
                let offers = item["offers"].items
                let prices = offers.compactMap { $0["amount"].int }
                if let low = prices.min() {
                    Text("候補 \(offers.count) 件 ・ \(ShoppingLabels.amount(.int(low)))\(prices.count > 1 ? "〜" : "")")
                } else {
                    Text(offers.isEmpty ? "詳細から製品候補を追加できます" : "候補 \(offers.count) 件")
                }
            }
            if let last = item["purchases"].items.first, last["amount"].int != nil {
                Text("前回 \(ShoppingLabels.amount(last["amount"]))")
            }
            if let note = item["note"].string, !note.isEmpty {
                Text(verbatim: note).lineLimit(2)
            }
        }
        .font(.subheadline)
        .foregroundStyle(Color.primary.opacity(0.80))
        .fixedSize(horizontal: false, vertical: true)
    }
}
