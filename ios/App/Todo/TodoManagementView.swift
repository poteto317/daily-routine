import SwiftUI

struct TodoManagementView: View {
    @Environment(DailyStore.self) private var store
    @Environment(AppNavigation.self) private var navigation
    @Environment(\.dynamicTypeSize) private var type
    @State private var actions = TodoActions()
    @State private var editor: TodoSheet?
    @State private var categories: Bool

    init(showCategories: Bool = false) { _categories = State(initialValue: showCategories) }

    var body: some View {
        GeometryReader { proxy in
            if let todos = try? TodoLists(store.data), store.isCurrent {
                let wide = proxy.size.width >= 740 && !type.isAccessibilitySize
                DailyPage("Todo管理", systemImage: "checklist", subtitle: "リスト \(todos.lists.count)件　カテゴリ \(todos.categories.count)件",
                          tint: DailyTheme.teal) {
                    if wide {
                        HStack(alignment: .top, spacing: 16) {
                            lists(todos)
                            groups(todos)
                        }
                    } else {
                        if type.isAccessibilitySize {
                            selector.pickerStyle(.menu)
                        } else {
                            selector.pickerStyle(.segmented)
                        }
                        if categories { groups(todos) } else { lists(todos) }
                    }
                }
            } else {
                ContentUnavailableView("Todoを開けません", systemImage: "exclamationmark.triangle",
                                       description: Text(TodoError.invalid.localizedDescription))
            }
        }
        .modifier(TodoHistoryModifier(actions: actions, active: editor == nil))
        .sheet(item: $editor) { $0.editor(history: actions.history) }
        .tint(DailyTheme.teal)
    }

    private var selector: some View {
        Picker("管理する項目", selection: $categories) {
            Text("リスト").tag(false)
            Text("カテゴリ").tag(true)
        }
        .controlSize(.large)
        .frame(minHeight: 44)
        .accessibilityIdentifier("todo.management.section")
    }

    private func lists(_ todos: TodoLists) -> some View {
        DailySection("リスト", systemImage: "rectangle.stack", tint: DailyTheme.teal) {
            RecordActions {
                Button("新規リスト", systemImage: "plus") { editor = TodoSheet(.list(nil), todos) }
                    .dailyProminent()
                    .accessibilityIdentifier("todo.list.new")
                if todos.lists.count > 1 {
                    Button("並べ替え", systemImage: "arrow.up.arrow.down") {
                        editor = TodoSheet(.arrange(.lists), todos)
                    }
                    .accessibilityIdentifier("todo.list.order")
                }
            }
            if todos.lists.isEmpty {
                Text("リストを作って、やることを書き出しましょう。").foregroundStyle(TodoTone.ink)
            } else {
                LazyVStack(spacing: 14) {
                    ForEach(todos.orderedLists, id: \.todoID) { list in
                        Divider()
                        listRow(list, todos)
                    }
                }
            }
        }
    }

    private func listRow(_ list: J, _ todos: TodoLists) -> some View {
        let id = list.todoID
        let progress = TodoProgress(list["items"].items)
        return VStack(alignment: .leading, spacing: 8) {
            Button {
                navigation.open(TodoMenuOrder.route(id))
            } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 5) {
                        Text(list.todoTitle).font(.headline).foregroundStyle(.primary)
                        if list["isHidden"].bool == true {
                            Label("メニューでは非表示", systemImage: "eye.slash").font(.caption).foregroundStyle(TodoTone.ink)
                        }
                    }
                    Spacer()
                    Image(systemName: "chevron.right").font(.subheadline).foregroundStyle(DailyTheme.teal)
                }
                .frame(minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("todo.list.open." + id)
            TodoProgressBar(progress: progress)
            RecordActions {
                Button("設定", systemImage: "slider.horizontal.3") { editor = TodoSheet(.list(list), todos) }
                    .frame(minHeight: 44).accessibilityLabel("\(list.todoTitle)の設定")
                Button("複製", systemImage: "square.on.square") { editor = TodoSheet(.duplicate(list), todos) }
                    .frame(minHeight: 44).accessibilityLabel("\(list.todoTitle)を複製")
                DeleteRecordButton(list.todoTitle, message: "このリストと、非表示の項目を含む全\(progress.total)件のTodoを削除します。") {
                    try await actions.history.save(store, expected: todos) { current, _ in try current.deleteList(id) }
                }
            }
            .font(.subheadline)
        }
    }

    private func groups(_ todos: TodoLists) -> some View {
        DailySection("カテゴリ", systemImage: "tag", tint: DailyTheme.teal) {
            RecordActions {
                Button("新規カテゴリ", systemImage: "plus") { editor = TodoSheet(.category(nil), todos) }
                    .dailyProminent()
                    .accessibilityIdentifier("todo.category.new")
                if todos.categories.count > 1 {
                    Button("並べ替え", systemImage: "arrow.up.arrow.down") {
                        editor = TodoSheet(.arrange(.categories), todos)
                    }
                    .accessibilityIdentifier("todo.category.order")
                }
            }
            if todos.categories.isEmpty {
                Text("カテゴリを作ると、どのリストでも同じ分類と色を使えます。").foregroundStyle(TodoTone.ink)
            } else {
                Text("すべてのリストでこの順に並びます。").font(.subheadline).foregroundStyle(TodoTone.ink)
                LazyVStack(spacing: 10) {
                    ForEach(todos.categories, id: \.todoID) { category in
                        Divider()
                        categoryRow(category, todos)
                    }
                }
            }
        }
    }

    private func categoryRow(_ category: J, _ todos: TodoLists) -> some View {
        let name = category["name"].string ?? ""
        let tone = TodoTone.find(category["color"].string)
        return HStack {
            Button {
                editor = TodoSheet(.category(category), todos)
            } label: {
                HStack {
                    Circle().fill(tone.color).frame(width: 16, height: 16)
                        .overlay(Circle().stroke(DailyTheme.outline))
                    Text(name).foregroundStyle(.primary)
                    Spacer()
                    Image(systemName: "pencil").foregroundStyle(DailyTheme.teal)
                }
                .frame(minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel("\(name)を編集、背景色\(tone.label)")
            DeleteRecordButton(name, message: "このカテゴリのTodoは残り、すべてのリストで未分類として表示されます。") {
                try await actions.history.save(store, expected: todos) { current, _ in
                    try current.deleteCategory(category.todoID)
                }
            }
            .labelStyle(.iconOnly)
            .frame(minWidth: 44)
        }
    }
}
