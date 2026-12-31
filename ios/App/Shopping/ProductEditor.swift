import SwiftUI

struct ShoppingField: View {
    let title: String
    let hint: String
    @Binding var text: String
    let identifier: String
    var keyboard: UIKeyboardType = .default
    var multiline = false
    @FocusState private var focused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(title)
                .font(.subheadline).foregroundStyle(Color.primary.opacity(0.80))
                .accessibilityHidden(true)
            TextField(hint, text: $text, axis: multiline || keyboard == .URL ? .vertical : .horizontal)
                .lineLimit(multiline ? 3...8 : 1...8)
                .keyboardType(keyboard)
                .autocorrectionDisabled(keyboard != .default)
                .textInputAutocapitalization(keyboard == .URL ? .never : .sentences)
                .focused($focused)
                .accessibilityLabel(title)
                .accessibilityIdentifier(identifier)
                .frame(minHeight: 44)
                .toolbar {
                    ToolbarItemGroup(placement: .keyboard) {
                        if focused && (multiline || keyboard == .numberPad || keyboard == .URL) {
                            Spacer()
                            Button("完了") { focused = false }
                        }
                    }
                }
        }
    }
}

struct ShoppingIssue: View {
    let issue: ShoppingError

    var body: some View {
        Label(issue.localizedDescription, systemImage: "exclamationmark.triangle")
            .foregroundStyle(DailyTheme.warm)
            .font(.callout)
            .fixedSize(horizontal: false, vertical: true)
    }
}

struct ProductEditor: View {
    @Environment(DailyStore.self) private var store
    @State private var draft: ProductDraft
    private let initial: ProductDraft

    init(draft: ProductDraft) {
        initial = draft
        _draft = State(initialValue: draft)
    }

    var body: some View {
        let changed = draft != initial
        let title = draft.original == nil ? "候補を追加" : "候補を編集"
        RecordEditor(title, isDirty: changed, canSave: changed && draft.issue == nil, save: save) {
            Section {
                ShoppingField(title: "製品名", hint: "例　ステンレス 1 L", text: $draft.product,
                              identifier: "shopping.offer.product")
                ShoppingField(title: "購入先（任意）", hint: "店名やサイト名", text: $draft.store,
                              identifier: "shopping.offer.store")
                ShoppingField(title: "予定価格（円・任意）", hint: "例　2980", text: $draft.amount,
                              identifier: "shopping.offer.amount", keyboard: .numberPad)
                if let issue = draft.issue, issue == .amount || (issue == .product && !draft.product.isEmpty) {
                    ShoppingIssue(issue: issue)
                }
            } header: {
                BudgetFormHeading(draft.item.shoppingName)
            } footer: {
                Text("予定価格は比較用です。実際に支払った金額は購入時に入力します。")
                    .font(.subheadline).foregroundStyle(Color.primary.opacity(0.80))
            }
            Section {
                ShoppingField(title: "商品 URL（任意）", hint: "https://", text: $draft.url,
                              identifier: "shopping.offer.url", keyboard: .URL)
                if ShoppingValidation.productLink(draft.url) == nil { ShoppingIssue(issue: .link) }
                ShoppingField(title: "メモ（任意）", hint: "容量、送料、気になる点など", text: $draft.note,
                              identifier: "shopping.offer.note", multiline: true)
            }
        }
    }

    private func save() async throws {
        let input = draft
        try await store.edit { try input.save(in: &$0) }
    }
}
