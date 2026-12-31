import SwiftUI

/// 撮影・送信と、読み取り後の確認を分ける。写真は確認用シート以外に書き出さない。
struct ReceiptView: View {
    @Environment(DailyStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @State private var capture: ReceiptCapture?
    @State private var issue: String?
    @State private var completedDate: String?
    let saved: (String) -> Void

    var body: some View {
        NavigationStack {
            DailyPage("レシートから登録", systemImage: "doc.viewfinder", tint: DailyTheme.teal) {
                DailySection("写真の読み取り", systemImage: "camera", tint: DailyTheme.teal) {
                    if PhotoRequest.denial(for: store) == nil {
                        Text("利用は日本時間で 1 日 20 回まで。登録前に日付、支払合計、カテゴリを訂正できます。")
                            .font(.callout).foregroundStyle(.secondary)
                    }
                    PhotoInput(.receipt(Checkout.categories(store.data))) { response, sent, jpeg in
                        guard store.isCurrent else { throw ProfileError.inactive }
                        guard let draft = try ReceiptDraft.decode(response, sent: sent), let jpeg else {
                            issue = "日本円のレシートを 1 枚だけ、日付と合計が見えるように撮り直してください。"
                            return
                        }
                        issue = nil
                        capture = ReceiptCapture(draft: draft, jpeg: jpeg)
                    }
                    if let issue {
                        Label(issue, systemImage: "exclamationmark.triangle").foregroundStyle(DailyTheme.warm)
                    }
                }
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("閉じる") { dismiss() }.keyboardShortcut(.cancelAction)
                }
            }
        }
        .sheet(item: $capture, onDismiss: finish) { capture in
            ReceiptEditor(capture: capture, data: store.data) { completedDate = $0 }
        }
        .onChange(of: store.isCurrent) { if !store.isCurrent { clear() } }
        .onChange(of: store.sessionID) { clear() }
        .onDisappear { clear() }
    }

    private func finish() {
        capture = nil
        guard let date = completedDate, store.isCurrent else { return }
        saved(date)
        dismiss()
    }

    private func clear() {
        capture = nil
        completedDate = nil
        issue = nil
    }
}

struct ReceiptCapture: Identifiable {
    let id = UUID()
    let draft: ReceiptDraft
    let jpeg: Data
}

struct ReceiptEditor: View {
    @Environment(DailyStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var draft: ReceiptDraft
    @State private var selection: Checkout.Selection
    @State private var retaking = false
    private let jpeg: Data
    private let saved: (String) -> Void

    init(capture: ReceiptCapture, data: J, saved: @escaping (String) -> Void) {
        let draft = capture.draft
        self.jpeg = capture.jpeg
        self.saved = saved
        _draft = State(initialValue: draft)
        let valid = draft.categoryID.isEmpty || Checkout.categories(data).contains { $0["id"].string == draft.categoryID }
        _selection = State(initialValue: Checkout.Selection(
            .receipt, data: data, date: draft.date, amount: Expenses.parseYen(draft.amount, positive: true),
            categoryID: valid ? draft.categoryID : nil
        ))
    }

    private var amount: Int? { Expenses.parseYen(draft.amount, positive: true) }

    var body: some View {
        let valid = ReceiptDraft.validDate(draft.date) && amount != nil && selection.review != nil &&
            selection.date == draft.date && selection.amount == amount
        let title = typeSize.isAccessibilitySize ? "登録確認" : "読み取り内容を確認"
        RecordEditor(title, isDirty: true, canSave: valid, save: save) {
            Section {
                Text("写真と照らし合わせ、日付・金額・会計を確認してから保存してください。")
                    .font(.callout)
                if let image = UIImage(data: jpeg) {
                    NavigationLink {
                        ReceiptZoom(image: image)
                    } label: {
                        let thumbnail = Image(uiImage: image).resizable().scaledToFit()
                            .frame(width: 54, height: 64).privacySensitive().accessibilityHidden(true)
                        let label = Text("写真を拡大して確認").foregroundStyle(Color.primary)
                        ViewThatFits(in: .horizontal) {
                            HStack(spacing: 12) {
                                thumbnail
                                Image(systemName: "plus.magnifyingglass").foregroundStyle(DailyTheme.blue)
                                label
                            }
                            .fixedSize()
                            VStack(alignment: .leading, spacing: 8) {
                                thumbnail
                                label.fixedSize(horizontal: false, vertical: true)
                            }
                        }
                        .accessibilityElement(children: .ignore)
                        .accessibilityLabel("写真を拡大して確認")
                    }
                }
                Button("撮り直す・選び直す", systemImage: "camera.rotate") { retaking = true }
                    .foregroundStyle(DailyTheme.blue)
                    .fixedSize(horizontal: false, vertical: true)
                    .confirmationDialog("確認中の写真と入力を破棄しますか？", isPresented: $retaking, titleVisibility: .visible) {
                        Button("破棄して撮影・選択に戻る", role: .destructive) { dismiss() }
                        Button("確認を続ける", role: .cancel) {}
                    }
            }
            Section(header: BudgetFormHeading("購入日と支払合計")) {
                if !ReceiptDraft.validDate(draft.date) {
                    Label("日付を読み取れませんでした。購入日を選んでください。", systemImage: "calendar.badge.exclamationmark")
                        .foregroundStyle(DailyTheme.warm)
                    Button("今日の日付を使う") { draft.date = store.today }
                }
                RecordDatePicker("購入日", day: $draft.date,
                                 range: (JST.date("1000-01-01") ?? .distantPast)...(JST.date("9999-12-31") ?? .distantFuture))
                BudgetAmountField("支払合計（円）", text: $draft.amount)
                if amount == nil {
                    Text("1 円以上の整数を入力してください。").font(.callout).foregroundStyle(DailyTheme.warm)
                }
            }
            ExpenseMatches(selection: $selection)
        }
        .onChange(of: draft) { selection.change(date: draft.date, amount: amount) }
    }

    private func save() async throws {
        guard let amount, let checked = selection.review, checked.day.date == draft.date,
              selection.amount == amount else { throw BudgetError.changed }
        do {
            try await store.edit { try Checkout.applyReceipt(checked, amount: amount, to: &$0) }
        } catch let error as BudgetError {
            if error == .category || error == .changed {
                selection.reload(store.data)
            }
            throw error
        }
        saved(checked.day.date)
    }
}

private struct ReceiptZoom: View {
    let image: UIImage
    @State private var zoom: CGFloat = 1
    @GestureState private var pinch: CGFloat = 1

    var body: some View {
        GeometryReader { frame in
            let scale = min(6, max(1, zoom * pinch))
            ScrollView([.horizontal, .vertical]) {
                Image(uiImage: image).resizable().scaledToFit()
                    .frame(width: frame.size.width * scale)
                    .accessibilityLabel("読み取ったレシート")
                    .privacySensitive()
            }
            .simultaneousGesture(MagnifyGesture()
                .updating($pinch) { value, state, _ in state = value.magnification }
                .onEnded { value in zoom = min(6, max(1, zoom * value.magnification)) })
        }
        .navigationTitle("レシートの写真")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .bottomBar) {
                Button("縮小", systemImage: "minus.magnifyingglass") { zoom = max(1, zoom - 1) }.disabled(zoom <= 1)
                Spacer()
                Button("元のサイズ") { zoom = 1 }
                Spacer()
                Button("拡大", systemImage: "plus.magnifyingglass") { zoom = min(6, zoom + 1) }.disabled(zoom >= 6)
            }
        }
    }
}
