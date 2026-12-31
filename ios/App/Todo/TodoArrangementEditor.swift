import SwiftUI

struct TodoArrangementEditor: View {
    @Environment(DailyStore.self) private var store
    let arrangement: TodoArrangement
    let original: TodoLists
    let history: TodoHistory
    @State private var draft: TodoLists
    @State private var steps: [Step] = []
    @State private var issue: String?

    init(_ arrangement: TodoArrangement, original: TodoLists, history: TodoHistory) {
        self.arrangement = arrangement
        self.original = original
        self.history = history
        _draft = State(initialValue: original)
    }

    private enum Step {
        case move(TodoMove)
        case shift(String, String, Int)

        func apply(_ arrangement: TodoArrangement, in todos: inout TodoLists, at: String) throws {
            switch self {
            case .move(let move): try arrangement.move(move, in: &todos, at: at)
            case .shift(let listID, let id, let delta): try todos.shift(in: listID, id: id, by: delta, at: at)
            }
        }
    }

    private var hierarchy: Bool {
        if case .hierarchy = arrangement { return true }
        return false
    }

    var body: some View {
        RecordEditor(arrangement.title, isDirty: !steps.isEmpty, canSave: !steps.isEmpty, save: {
            try await history.save(store, expected: original) { todos, at in
                for step in steps { try step.apply(arrangement, in: &todos, at: at) }
            }
        }) {
            Section {
                TodoOrderInstructions(arrangement: arrangement, editing: !hierarchy)
            }
            if let groups = try? arrangement.groups(draft) {
                if !hierarchy && !groups.contains(where: { $0.rows.count > 1 }) {
                    Text("今の表示で並べ替えられる項目はありません。")
                }
                ForEach(groups) { group in
                    Section {
                        if case .hierarchy(let listID) = arrangement {
                            ForEach(Array(group.rows.enumerated()), id: \.element.todoID) { index, item in
                                hierarchyRow(item, at: index, in: group.rows, listID: listID)
                            }
                        } else {
                            ForEach(Array(group.rows.enumerated()), id: \.element.todoID) { index, item in
                                orderRow(item, at: index, in: group.rows)
                                    .moveDisabled(group.rows.count < 2)
                            }
                            .onMove { offsets, destination in move(group.rows, offsets, destination) }
                        }
                    } header: {
                        Text(group.title).foregroundStyle(TodoTone.ink)
                    }
                }
            } else {
                Text(TodoError.changed.localizedDescription).foregroundStyle(.red)
            }
        }
        .alert("変更できませんでした", isPresented: Binding(
            get: { issue != nil }, set: { if !$0 { issue = nil } }
        )) {
            Button("閉じる", role: .cancel) {}
        } message: { Text(issue ?? "") }
    }

    private func apply(_ step: Step) {
        do {
            try step.apply(arrangement, in: &draft, at: JST.iso(Date()))
            steps.append(step)
            issue = nil
        } catch { issue = error.localizedDescription }
    }

    private func move(_ rows: [J], _ offsets: IndexSet, _ destination: Int) {
        if let movement = TodoMove(rows: rows, offsets: offsets, destination: destination) {
            apply(.move(movement))
        }
    }

    private func orderRow(_ item: J, at index: Int, in rows: [J]) -> some View {
        let title = item["name"].string ?? item.todoTitle
        return ViewThatFits(in: .horizontal) {
            HStack {
                label(item, title: title).fixedSize()
                Spacer(minLength: 0)
                arrows(rows, at: index, title: title)
            }
            VStack(alignment: .leading, spacing: 2) {
                label(item, title: title)
                arrows(rows, at: index, title: title)
            }
        }
    }

    private func label(_ item: J, title: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).fontWeight(.medium)
            if item["isHidden"].bool == true {
                Label("メニューでは非表示", systemImage: "eye.slash").font(.caption).foregroundStyle(TodoTone.ink)
            }
        }
    }

    private func arrows(_ rows: [J], at index: Int, title: String) -> some View {
        HStack(spacing: 0) {
            arrow("\(title)を上へ", "arrow.up", enabled: index > 0) { move(rows, [index], index - 1) }
            arrow("\(title)を下へ", "arrow.down", enabled: index + 1 < rows.count) { move(rows, [index], index + 2) }
        }
    }

    private func hierarchyRow(_ item: J, at index: Int, in rows: [J], listID: String) -> some View {
        let left = TodoLists.canShift(rows, index: index, by: -1)
        let right = TodoLists.canShift(rows, index: index, by: 1)
        let shift: (Int) -> Void = { apply(.shift(listID, item.todoID, $0)) }
        return HStack {
            VStack(alignment: .leading, spacing: 4) {
                Text(item.todoTitle).fontWeight(.medium)
                Text("階層 \(item.todoDepth)" + (item.todoDone ? " ・ 完了" : ""))
                    .font(.caption).foregroundStyle(TodoTone.ink)
            }
            .padding(.leading, CGFloat(item.todoDepth) * 10)
            Spacer(minLength: 0)
            HStack(spacing: 0) {
                arrow("\(item.todoTitle)を一段浅く", "decrease.indent", enabled: left) { shift(-1) }
                arrow("\(item.todoTitle)を一段深く", "increase.indent", enabled: right) { shift(1) }
            }
        }
        .swipeActions(edge: .leading, allowsFullSwipe: true) {
            if right { Button("深く", systemImage: "increase.indent") { shift(1) }.tint(DailyTheme.teal) }
        }
        .swipeActions(edge: .trailing, allowsFullSwipe: true) {
            if left { Button("浅く", systemImage: "decrease.indent") { shift(-1) }.tint(DailyTheme.blue) }
        }
    }

    private func arrow(_ label: String, _ symbol: String, enabled: Bool,
                       perform: @escaping () -> Void) -> some View {
        Button(action: perform) {
            Image(systemName: symbol).frame(width: 44, height: 44).contentShape(Rectangle())
        }
        .buttonStyle(.borderless)
        .accessibilityLabel(label)
        .disabled(!enabled)
    }
}

private struct TodoOrderInstructions: View {
    @Environment(\.editMode) private var mode
    let arrangement: TodoArrangement
    let editing: Bool

    var body: some View {
        Text(arrangement.instructions)
            .font(.subheadline).foregroundStyle(TodoTone.ink)
            .onAppear { mode?.wrappedValue = editing ? .active : .inactive }
    }
}
