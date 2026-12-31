import SwiftUI

struct TodoSheet: Identifiable {
    enum Kind {
        case list(J?), duplicate(J), category(J?)
        case item(list: String, row: J)
        case color(list: J, selected: Set<String>?)
        case paste(TodoCut)
        case arrange(TodoArrangement)
    }

    let id = UUID()
    let kind: Kind
    let original: TodoLists

    init(_ kind: Kind, _ original: TodoLists) {
        self.kind = kind
        self.original = original
    }

    @ViewBuilder
    func editor(history: TodoHistory, saved: @escaping () -> Void = {}) -> some View {
        switch kind {
        case .arrange(let arrangement):
            TodoArrangementEditor(arrangement, original: original, history: history)
        case .paste(let cut):
            TodoPasteEditor(cut: cut, original: original, history: history, saved: saved)
        default:
            TodoEditor(sheet: self, history: history, saved: saved)
        }
    }
}

private struct TodoFields: Equatable {
    var title = ""
    var color: String?
    var categoryID: String?
    var hidden = false
    var hideCompleted = false
    var position = "last"

    init(_ kind: TodoSheet.Kind) {
        switch kind {
        case .list(let list):
            title = list?.todoTitle ?? ""
            color = list?["defaultItemBgColor"].string
            position = list?["addItemPosition"].string ?? "last"
            hidden = list?["isHidden"].bool == true
            hideCompleted = list?["hideCompleted"].bool == true
        case .duplicate(let list):
            title = list.todoTitle + " のコピー"
        case .category(let category):
            title = category?["name"].string ?? ""
            color = category?["color"].string
        case .item(_, let item):
            title = item.todoTitle
            categoryID = item["categoryId"].string
            color = item["bgColor"].string
        case .color(let list, let selected):
            let items = list["items"].items.filter { selected?.contains($0.todoID) != false }
            let colors = Set(items.map { $0["bgColor"].string })
            color = colors.count == 1 ? items.first?["bgColor"].string : list["defaultItemBgColor"].string
        case .arrange, .paste: break
        }
    }

    func apply(_ kind: TodoSheet.Kind, to todos: inout TodoLists, at: String) throws {
        switch kind {
        case .list(let list):
            let id = list?.todoID ?? UUID().uuidString
            if list == nil { try todos.createList(title: title, id: id, at: at) }
            try todos.configure(id, title: title, position: position, color: color,
                                hideCompleted: hideCompleted, hidden: hidden, at: at)
        case .duplicate(let list):
            try todos.duplicate(list.todoID, title: title, at: at)
        case .category(let category):
            if let category {
                try todos.editCategory(category.todoID, name: title, color: color)
            } else {
                try todos.createCategory(name: title, color: color, at: at)
            }
        case .item(let listID, let row):
            try todos.editItem(in: listID, id: row.todoID, title: title, categoryID: categoryID, color: color, at: at)
        case .color(let list, let selected):
            try todos.setColor(in: list.todoID, color: color, selected: selected, at: at)
        case .paste, .arrange: throw TodoError.invalid
        }
    }
}

private struct TodoEditor: View {
    @Environment(DailyStore.self) private var store
    let sheet: TodoSheet
    let history: TodoHistory
    let saved: () -> Void
    @State private var fields: TodoFields

    init(sheet: TodoSheet, history: TodoHistory, saved: @escaping () -> Void) {
        self.sheet = sheet
        self.history = history
        self.saved = saved
        _fields = State(initialValue: TodoFields(sheet.kind))
    }

    private var title: String {
        switch sheet.kind {
        case .list(let row): row == nil ? "リストの作成" : "リストの設定"
        case .category(let row): row == nil ? "カテゴリの作成" : "カテゴリの編集"
        case .duplicate: "リストの複製"
        case .item: "Todoの編集"
        case .color: "一括背景色変更"
        case .paste, .arrange: "Todo"
        }
    }

    private var valid: Bool {
        if case .color = sheet.kind { return true }
        return !fields.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    var body: some View {
        RecordEditor(title, isDirty: fields != TodoFields(sheet.kind), canSave: valid, save: {
            try await history.save(store, expected: sheet.original) { todos, at in
                try fields.apply(sheet.kind, to: &todos, at: at)
            }
            saved()
        }) {
            switch sheet.kind {
            case .list:
                name("リスト名")
                Section {
                    Toggle("完了したTodoを隠す", isOn: $fields.hideCompleted)
                    Toggle("メニューから隠す", isOn: $fields.hidden)
                } header: { Text("表示").foregroundStyle(TodoTone.ink) }
                Section {
                    Picker("追加位置", selection: $fields.position) {
                        Text("先頭").tag("first")
                        Text("末尾").tag("last")
                        if !["first", "last"].contains(fields.position) {
                            Text("現在の設定").tag(fields.position)
                        }
                    }
                    TodoPalette(selected: $fields.color)
                } header: { Text("新しいTodoの設定").foregroundStyle(TodoTone.ink) }
            case .duplicate(let list):
                name("複製先のリスト名")
                Text("「\(list.todoTitle)」の全\(list["items"].items.count)件と設定を複製します。非表示の項目と完了状態も引き継ぎます。")
            case .category:
                name("カテゴリ名")
                Section {
                    TodoPalette(selected: $fields.color)
                } footer: {
                    Text("色を指定すると、各Todoの背景色より優先されます。").foregroundStyle(TodoTone.ink)
                }
            case .item:
                name("Todo名")
                Section {
                    Picker("カテゴリ", selection: $fields.categoryID) {
                        Text("未分類").tag(String?.none)
                        ForEach(sheet.original.categories, id: \.todoID) { row in
                            Text(row["name"].string ?? "").tag(Optional(row.todoID))
                        }
                        if let id = fields.categoryID, !sheet.original.categories.contains(where: { $0.todoID == id }) {
                            Text("未分類（削除済み）").tag(Optional(id))
                        }
                    }
                    TodoPalette(selected: $fields.color)
                } footer: {
                    Text("カテゴリに背景色がある場合は、そちらが優先されます。").foregroundStyle(TodoTone.ink)
                }
            case .color(let list, let selected):
                Section {
                    if let selected {
                        Text("選択した\(selected.count)件の背景色を変更します。")
                    } else {
                        Text("非表示の項目を含む全\(list["items"].items.count)件と、新しいTodoの既定色を変更します。")
                    }
                    TodoPalette(selected: $fields.color)
                } footer: { Text("カテゴリに設定された色は変わりません。").foregroundStyle(TodoTone.ink) }
            case .arrange, .paste: EmptyView()
            }
        }
    }

    private func name(_ hint: String) -> some View {
        Section {
            TextField(hint, text: $fields.title, axis: .vertical)
                .lineLimit(1...5)
                .accessibilityIdentifier("todo.name")
        } header: { Text(hint).foregroundStyle(TodoTone.ink) }
    }
}

private struct TodoPasteEditor: View {
    @Environment(DailyStore.self) private var store
    let cut: TodoCut
    let original: TodoLists
    let history: TodoHistory
    let saved: () -> Void
    @State private var target: String?
    @State private var below: String?

    private var destination: String { target ?? cut.source.todoID }

    var body: some View {
        RecordEditor("貼り付け先", isDirty: false, save: {
            try await history.save(store, expected: original) { todos, at in
                try todos.paste(cut, into: destination, at: at, below: below)
            }
            saved()
        }) {
            Section {
                Picker("リスト", selection: Binding(get: { destination }, set: { target = $0; below = nil })) {
                    ForEach(original.orderedLists, id: \.todoID) { list in
                        Text(list.todoTitle + (list["isHidden"].bool == true ? "（非表示）" : ""))
                            .tag(list.todoID)
                            .disabled(!cut.allows(list))
                    }
                }
                .accessibilityIdentifier("todo.paste.list")
                if let list = try? original.list(destination) {
                    Picker("挿入位置", selection: $below) {
                        Text("末尾").tag(String?.none)
                        ForEach(cut.anchors(in: list), id: \.todoID) { row in
                            Text("「\(row.todoTitle)」の下").tag(Optional(row.todoID))
                        }
                    }
                    .accessibilityIdentifier("todo.paste.position")
                }
            } header: {
                Text("「\(cut.source.todoTitle)」から\(cut.moving.count)件を移動").foregroundStyle(TodoTone.ink)
            } footer: {
                Text("保存したときだけ、選択したTodoを移動します。移動先に子がある場合は、その子孫の後ろへ入ります。").foregroundStyle(TodoTone.ink)
            }
            Section {
                ForEach(cut.moving, id: \.todoID) { row in
                    Text(row.todoTitle).padding(.leading, CGFloat(row.todoDepth) * 10)
                }
            } header: { Text("切り取り中").foregroundStyle(TodoTone.ink) }
        }
    }
}
