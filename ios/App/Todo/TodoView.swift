import SwiftUI

struct TodoView: View {
    let listID: String

    var body: some View { TodoDetail(listID: listID).id(listID) }
}

private enum TodoInput: Equatable {
    case add, insert(String), rename(String)

    var target: String? {
        switch self {
        case .add: nil
        case .insert(let id), .rename(let id): id
        }
    }

    var isRename: Bool {
        if case .rename = self { return true }
        return false
    }
}

private struct TodoDetail: View {
    @Environment(DailyStore.self) private var store
    @Environment(AppNavigation.self) private var navigation
    let listID: String
    @State private var actions = TodoActions()
    @State private var editor: TodoSheet?
    @State private var deletion: TodoRemoval?
    @State private var collapsed: Set<String> = []
    @State private var selection: Set<String> = []
    @State private var selectionBase: TodoLists?
    @State private var input: TodoInput = .add
    @State private var inputBase: TodoLists?
    @State private var text = ""
    @FocusState private var focused: Bool

    private struct TodoRemoval {
        let row: J
        let expected: TodoLists
    }

    private var selecting: Bool { selectionBase != nil }
    private var editing: Bool { inputBase != nil }

    var body: some View {
        Group {
            if !store.isCurrent {
                ContentUnavailableView("利用者が変わりました", systemImage: "person.crop.circle.badge.exclamationmark")
            } else if let todos = try? TodoLists(store.data) {
                if let list = try? todos.list(listID),
                   let outline = try? TodoOutline(list: list, categories: todos.categories, collapsed: collapsed) {
                    content(todos, outline)
                } else {
                    missing("リストが見つかりません")
                }
            } else {
                missing("Todoの形式を確認できません")
            }
        }
        .background(DailyTheme.background)
        .modifier(TodoHistoryModifier(actions: actions,
                                      active: !editing && !focused && !selecting && editor == nil && deletion == nil))
        .onChange(of: editor != nil) { _, presented in
            navigation.protectTodo(listID, editing: presented || editing)
        }
        .sheet(item: $editor) { sheet in
            sheet.editor(history: actions.history) { clearSelection() }
        }
        .confirmationDialog("このTodoを削除しますか？", isPresented: Binding(
            get: { deletion != nil }, set: { if !$0 { deletion = nil } }
        ), titleVisibility: .visible, presenting: deletion) { target in
            Button("削除する", role: .destructive) {
                actions.perform {
                    try await actions.history.save(store, expected: target.expected) { todos, at in
                        try todos.deleteItem(in: listID, id: target.row.todoID, at: at)
                    }
                }
            }
            Button("キャンセル", role: .cancel) {}
        } message: { target in
            Text("「\(target.row.todoTitle)」のみ削除します。子孫のTodoは残り、親との関係が変わることがあります。")
        }
        .tint(DailyTheme.teal)
    }

    private func missing(_ message: String) -> some View {
        DailyPage(message, systemImage: "exclamationmark.triangle") {
            if editing { staleInput }
            else { Button("リスト管理へ") { navigation.open("todo-list-management") }.dailyProminent() }
        }
    }

    private func content(_ todos: TodoLists, _ outline: TodoOutline) -> some View {
        let stale = inputBase != nil && inputBase != todos
        return DailyPage(outline.list.todoTitle, systemImage: "checklist", tint: DailyTheme.teal) {
            VStack(alignment: .leading, spacing: 10) {
                TodoProgressBar(progress: outline.progress)
                controls(todos, outline).disabled(editing || selecting)
                if stale {
                    staleInput
                } else if !selecting && input == .add {
                    entry(todos, outline)
                }
            }
            .padding(14)
            .background(DailyTheme.surface, in: .rect(cornerRadius: 18))

            if outline.ordered.isEmpty {
                if outline.items.isEmpty {
                    ContentUnavailableView("まだTodoがありません", systemImage: "tray",
                                           description: Text("上の入力欄から追加できます。"))
                } else {
                    ContentUnavailableView("すべて完了しました", systemImage: "checkmark.seal",
                                           description: Text("「完了を表示」で確認できます。"))
                }
            } else {
                LazyVStack(spacing: 8) {
                    ForEach(outline.ordered, id: \.todoID) { row in
                        if input != .rename(row.todoID) || stale {
                            TodoRow(row: row, outline: outline, selecting: selecting, selected: selection.contains(row.todoID)) {
                                act($0, row: row, todos: todos)
                            }
                            .disabled(editing)
                        }
                        if !stale, input.target == row.todoID {
                            entry(todos, outline)
                                .padding(10)
                                .background(DailyTheme.surface, in: .rect(cornerRadius: 14))
                                .onAppear { focused = true }
                        }
                    }
                }
            }
        }
        .safeAreaInset(edge: .bottom) {
            if selecting { selectionBar(todos, outline) }
        }
    }

    private func controls(_ todos: TodoLists, _ outline: TodoOutline) -> some View {
        let hidden = outline.list["hideCompleted"].bool == true
        return ViewThatFits(in: .horizontal) {
            HStack {
                visibility(hidden, todos)
                Spacer(minLength: 4)
                menuButtons(todos, outline)
            }.fixedSize(horizontal: true, vertical: false)
            VStack(alignment: .leading, spacing: 0) {
                visibility(hidden, todos)
                menuButtons(todos, outline)
            }
        }
        .buttonStyle(.borderless)
    }

    private func visibility(_ hidden: Bool, _ todos: TodoLists) -> some View {
        Button {
            actions.perform {
                try await actions.history.save(store, expected: todos) { current, at in
                    try current.update(listID, at: at) { $0["hideCompleted"] = .bool(!hidden) }
                }
            }
        } label: {
            Label(hidden ? "完了を表示" : "完了を隠す", systemImage: hidden ? "eye" : "eye.slash")
                .font(.subheadline.weight(.medium)).frame(minHeight: 44)
        }
        .accessibilityIdentifier("todo.filter")
    }

    private func menuButtons(_ todos: TodoLists, _ outline: TodoOutline) -> some View {
        HStack(spacing: 0) {
            Button {
                selectionBase = todos
                focused = false
            } label: {
                icon("checkmark.square")
            }
            .disabled(outline.visible.isEmpty)
            .accessibilityLabel("複数選択")
            .accessibilityIdentifier("todo.select")
            Menu {
                ForEach(todos.orderedLists, id: \.todoID) { list in
                    Button {
                        navigation.open(TodoMenuOrder.route(list.todoID))
                    } label: {
                        Label(list.todoTitle + (list["isHidden"].bool == true ? "（非表示）" : ""),
                              systemImage: list.todoID == listID ? "checkmark" : "list.bullet")
                    }
                }
                Divider()
                Button("リスト管理", systemImage: "rectangle.stack") { navigation.open("todo-list-management") }
            } label: { icon("rectangle.stack") }
            .accessibilityLabel("リストを切り替え")
            .accessibilityIdentifier("todo.switch")
            Menu {
                Button("リストの設定", systemImage: "slider.horizontal.3") { editor = TodoSheet(.list(outline.list), todos) }
                Button("一括背景色変更", systemImage: "paintpalette") {
                    editor = TodoSheet(.color(list: outline.list, selected: nil), todos)
                }
                Button("カテゴリ管理", systemImage: "tag") { navigation.open("todo-category-management") }
                Divider()
                Button("並べ替え", systemImage: "arrow.up.arrow.down") {
                    editor = TodoSheet(.arrange(.items(listID, collapsed: collapsed)), todos)
                }
                .disabled(outline.ordered.count < 2)
                .accessibilityIdentifier("todo.order")
                Button("階層を編集", systemImage: "increase.indent") {
                    editor = TodoSheet(.arrange(.hierarchy(listID)), todos)
                }
                .disabled(outline.items.isEmpty)
                .accessibilityIdentifier("todo.hierarchy")
                Button("すべて展開", systemImage: "chevron.down") { collapsed.removeAll() }
                    .disabled(collapsed.isEmpty)
            } label: { icon("ellipsis.circle") }
            .accessibilityLabel("リストの操作")
            .accessibilityIdentifier("todo.actions")
        }
    }

    private func icon(_ name: String) -> some View {
        Image(systemName: name).font(.title3).frame(width: 44, height: 44).contentShape(Rectangle())
    }

    private func entry(_ todos: TodoLists, _ outline: TodoOutline) -> some View {
        let empty = text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        let prompt = input.isRename ? "Todo名" : input == .add ? "新しいTodo" : "ここに追加"
        return HStack(spacing: 6) {
            TextField(prompt, text: Binding(get: { text }, set: { value in
                if inputBase == nil { inputBase = todos }
                if input == .add && value.isEmpty { inputBase = nil }
                text = value
                navigation.protectTodo(listID, editing: editing)
            }))
            .textFieldStyle(.roundedBorder)
            .focused($focused)
            .submitLabel(.done)
            .onSubmit { if !empty { submit(todos, outline) } }
            .accessibilityIdentifier(input == .add ? "todo.add" : "todo.inline")
            if editing {
                Button("キャンセル", systemImage: "xmark") { cancelInput() }
                    .frame(width: 44, height: 44)
                    .labelStyle(.iconOnly)
                    .accessibilityIdentifier("todo.cancel")
            }
            Button {
                submit(todos, outline)
            } label: {
                icon(input.isRename ? "checkmark.circle.fill" : "plus.circle.fill")
            }
            .accessibilityLabel(input.isRename ? "保存" : "追加")
            .disabled(empty)
            .accessibilityIdentifier("todo.submit")
        }
    }

    private var staleInput: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("編集中にTodoが変わりました。必要な入力をコピーしてから、最新の内容を開いてください。")
            Text(text).textSelection(.enabled)
            Button("入力を閉じる") { cancelInput() }.buttonStyle(.bordered)
        }
    }

    private func submit(_ todos: TodoLists, _ outline: TodoOutline) {
        let name = text
        let mode = input
        guard let expected = inputBase, expected == todos else { actions.issue = TodoError.changed.localizedDescription; return }
        actions.perform {
            try await actions.history.save(store, expected: expected) { current, at in
                if case .rename(let id) = mode {
                    guard let row = outline.items.first(where: { $0.todoID == id }) else { throw TodoError.changed }
                    try current.editItem(in: listID, id: id, title: name, categoryID: row["categoryId"].string,
                                         color: row["bgColor"].string, at: at)
                } else {
                    let rows = try outline.adding(title: name, id: UUID().uuidString, at: at, below: mode.target)
                    try current.update(listID, at: at) { $0["items"] = .array(rows) }
                }
            }
            cancelInput()
        }
    }

    private func cancelInput() {
        text = ""
        inputBase = nil
        navigation.protectTodo(listID, editing: false)
        input = .add
        focused = false
    }

    private func act(_ action: TodoRow.Action, row: J, todos: TodoLists) {
        let id = row.todoID
        focused = false
        switch action {
        case .toggle:
            actions.perform {
                try await actions.history.save(store, expected: todos) { current, at in
                    try current.toggle(in: listID, id: id, at: at)
                }
            }
        case .select:
            if selectionBase == nil { selectionBase = todos }
            if !selection.insert(id).inserted { selection.remove(id) }
        case .fold:
            if !collapsed.insert(id).inserted { collapsed.remove(id) }
        case .rename, .insert:
            inputBase = todos
            navigation.protectTodo(listID, editing: true)
            input = action == .rename ? .rename(id) : .insert(id)
            text = action == .rename ? row.todoTitle : ""
        case .edit: editor = TodoSheet(.item(list: listID, row: row), todos)
        case .delete: deletion = TodoRemoval(row: row, expected: todos)
        }
    }

    private func clearSelection() {
        selection.removeAll()
        selectionBase = nil
    }

    private func selectionBar(_ todos: TodoLists, _ outline: TodoOutline) -> some View {
        let stale = selectionBase != todos
        return VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(stale ? "内容が変わりました" : "\(selection.count)件選択中").font(.headline)
                Spacer()
                Button("選択解除") { clearSelection() }.frame(minHeight: 44)
            }
            if !stale {
                RecordActions {
                    Button("表示分すべて") { selection = Set(outline.visible.map(\.todoID)) }
                    Button("背景色") { editor = TodoSheet(.color(list: outline.list, selected: selection), todos) }
                        .disabled(selection.isEmpty)
                    Button("切り取り", systemImage: "scissors") {
                        do {
                            let cut = try TodoCut(source: outline.list, selected: selection)
                            editor = TodoSheet(.paste(cut), todos)
                        } catch { actions.issue = error.localizedDescription }
                    }
                    .dailyProminent()
                    .disabled(selection.isEmpty)
                    .accessibilityIdentifier("todo.cut")
                }
            }
        }
        .frame(maxWidth: 850)
        .padding(.horizontal, 16).padding(.bottom, 8)
        .frame(maxWidth: .infinity)
        .background(.regularMaterial)
    }
}
