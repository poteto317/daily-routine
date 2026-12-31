import SwiftUI

struct HomeView: View {
    @SceneStorage("routine.selectedDay") private var selection = ""

    var body: some View { RoutineHomeContent(selection: $selection) }
}

struct RoutineHomeContent: View {
    @Binding var selection: String
    @Environment(DailyStore.self) private var store
    @Environment(AppNavigation.self) private var navigation
    @State private var action = RoutineAction()
    @State private var form: FormItem?
    @State private var deletion: RoutineTarget?

    private struct FormItem: Identifiable {
        let id = UUID()
        let draft: RoutineDraft
        let target: RoutineTarget?
    }

    private var agenda: RoutineAgenda? {
        try? RoutineAgenda(store.data, local: store.local, now: store.now, selection: selection, session: store.sessionID)
    }

    var body: some View {
        Group {
            if let agenda {
                list(agenda)
                    .environment(\.editMode, .constant(agenda.editing ? .active : .inactive))
            } else {
                ContentUnavailableView {
                    Label("予定を開けません", systemImage: "calendar.badge.exclamationmark")
                } description: {
                    Text(RoutineIssue.malformed.message)
                } actions: {
                    Button("設定を開く") { navigation.open("settings") }.buttonStyle(.borderedProminent)
                }
            }
        }
        .frame(maxWidth: .infinity)
        .background(DailyTheme.background)
        .navigationTitle("ルーティン")
        .navigationBarTitleDisplayMode(.inline)
        .routineFeedback(action)
        .sheet(item: $form) { item in
            RoutineEditor(draft: item.draft, target: item.target) { draft in
                if let latest = agenda, !draft.days.contains(latest.selected), let day = draft.days.min() {
                    selection = latest.pin(day)
                }
            }
        }
        .confirmationDialog("ルーティンを削除しますか？", isPresented: .init(
            get: { deletion != nil }, set: { if !$0 { deletion = nil } }
        ), titleVisibility: .visible, presenting: deletion) { target in
            Button("\(Schedule.dayLabel(target.row.day))だけ削除", role: .destructive) { delete(target, whole: false) }
            if target.members.count > 1 {
                Button("グループ全体（\(target.members.count)件）を削除", role: .destructive) { delete(target, whole: true) }
            }
            Button("キャンセル", role: .cancel) {}
        } message: { target in
            let members = target.members.map { "\(Schedule.dayLabel($0.day))  \($0.start)  \($0.title)" }.joined(separator: "\n")
            Text("\(members)\n削除した予定の今日のチェックも消えます。過去の履歴は残ります。")
        }
    }

    private func list(_ agenda: RoutineAgenda) -> some View {
        List {
            VStack(alignment: .leading, spacing: 12) {
                RoutineSummary(agenda: agenda) { selection = "" }
                RoutineDayPicker(days: agenda.days, selected: [agenda.selected], today: agenda.today) { day in
                    selection = agenda.pin(day)
                }
                controls(agenda)
            }
            .routineListRow()
            if agenda.visible.isEmpty {
                empty(agenda).routineListRow()
            }
            ForEach(agenda.visible) { row in
                card(row, agenda: agenda)
                    .routineListRow()
                    .moveDisabled(!agenda.editing || agenda.visible.count < 2)
            }
            .onMove { indexes, destination in
                guard let from = indexes.first, indexes.count == 1 else { return }
                move(agenda, from: from, to: destination > from ? destination - 1 : destination)
            }
            links
                .routineListRow()
        }
        .listStyle(.plain)
        .scrollContentBackground(.hidden)
        .frame(maxWidth: 900)
        .accessibilityIdentifier("routine.list")
    }

    private func controls(_ agenda: RoutineAgenda) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            ViewThatFits(in: .horizontal) {
                HStack {
                    heading(agenda).fixedSize()
                    Spacer(minLength: 4)
                    actions(agenda).fixedSize()
                }
                VStack(alignment: .leading, spacing: 4) {
                    heading(agenda)
                    actions(agenda)
                }
            }
            if let category = agenda.category {
                Button {
                    filter(nil)
                } label: {
                    Label("\(category.label)の絞り込みを解除", systemImage: "xmark.circle.fill")
                        .font(.subheadline)
                        .frame(minHeight: 44)
                }
                .buttonStyle(.borderless)
            }
            if agenda.editing {
                Text("予定をタップして編集。並べ替えると移動した範囲の開始時刻を詰めます。")
                    .font(.footnote).foregroundStyle(RoutinePalette.muted)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    private func heading(_ agenda: RoutineAgenda) -> some View {
        let title = agenda.selected == agenda.today ? "今日" : Schedule.dayLabel(agenda.selected)
        return VStack(alignment: .leading, spacing: 3) {
            Text("\(title)の予定").font(.headline).accessibilityAddTraits(.isHeader)
            if !agenda.visible.isEmpty {
                let gap = agenda.availableStart.map { "空き \($0)〜" } ?? "空きなし"
                Text("\(gap)（\(agenda.newDraft.duration)分）")
                    .font(.caption).monospacedDigit().foregroundStyle(RoutinePalette.muted)
                    .accessibilityIdentifier("routine.gap")
            }
        }
    }

    private func actions(_ agenda: RoutineAgenda) -> some View {
        HStack(spacing: 6) {
            Menu {
                Button("すべて", systemImage: agenda.category == nil ? "checkmark" : "square.grid.2x2") {
                    filter(nil)
                }
                ForEach(RoutineCategory.allCases, id: \.self) { category in
                    Button(category.label, systemImage: category == agenda.category ? "checkmark" : category.symbol) {
                        filter(category)
                    }
                }
            } label: {
                Image(systemName: agenda.category == nil ? "line.3.horizontal.decrease.circle" :
                        "line.3.horizontal.decrease.circle.fill")
                    .font(.title3).frame(width: 44, height: 44)
            }
            .accessibilityLabel("カテゴリで絞り込み")
            .accessibilityValue(agenda.category?.label ?? "すべて")
            .accessibilityIdentifier("routine.filter")
            Button {
                setEditing(!agenda.editing)
            } label: {
                Text(agenda.editing ? "完了" : "編集").frame(minWidth: 44, minHeight: 44).contentShape(Rectangle())
            }
            .accessibilityLabel(agenda.editing ? "編集を終了" : "予定を編集")
            .accessibilityIdentifier("routine.mode")
            Button { add(agenda) } label: {
                Image(systemName: "plus").font(.headline)
                    .frame(width: 44, height: 44)
                    .foregroundStyle(DailyTheme.surface)
                    .background(DailyTheme.blue, in: .circle)
            }
            .keyboardShortcut("n", modifiers: .command)
            .accessibilityLabel("ルーティンを追加")
            .accessibilityIdentifier("routine.add")
        }
        .buttonStyle(.borderless)
    }

    private func card(_ row: RoutineRow, agenda: RoutineAgenda) -> some View {
        let target = RoutineTarget(row, in: agenda.rows)
        let edit = { form = FormItem(draft: .editing(target, whole: false), target: target) }
        let delete = { deletion = target }
        let editFirst = store.data["settings"]["swipeAction"].string == "edit"
        return RoutineCard(row: row, status: agenda.status(row), editing: agenda.editing, toggle: {
            action.run {
                try await store.edit { data in
                    guard store.today == agenda.date else { throw RoutineIssue.changed }
                    try RoutineProgress.toggle(&data, on: agenda.date, row: row, wasDone: agenda.status(row) == .done)
                }
            }
        }, edit: edit)
        .swipeActions(edge: .trailing, allowsFullSwipe: false) {
            if editFirst { editButton(edit) } else { deleteButton(delete) }
        }
        .swipeActions(edge: .leading, allowsFullSwipe: false) {
            if editFirst { deleteButton(delete) } else { editButton(edit) }
        }
        .contextMenu {
            editButton(edit)
            if !agenda.editing && agenda.visible.count > 1 {
                Button("並べ替え", systemImage: "arrow.up.arrow.down") { setEditing(true) }
            } else if let index = agenda.visible.firstIndex(of: row), agenda.visible.count > 1 {
                Button("上へ移動", systemImage: "arrow.up") { move(agenda, from: index, to: index - 1) }
                    .disabled(index == 0)
                Button("下へ移動", systemImage: "arrow.down") { move(agenda, from: index, to: index + 1) }
                    .disabled(index == agenda.visible.count - 1)
            }
            deleteButton(delete)
        }
    }

    private func editButton(_ edit: @escaping () -> Void) -> some View {
        Button("編集", systemImage: "pencil", action: edit).tint(DailyTheme.blue)
    }

    private func deleteButton(_ delete: @escaping () -> Void) -> some View {
        Button("削除", systemImage: "trash", role: .destructive, action: delete)
    }

    private func empty(_ agenda: RoutineAgenda) -> some View {
        let day = Schedule.dayLabel(agenda.selected)
        let filtered = agenda.category != nil && agenda.rows.contains(where: { $0.day == agenda.selected })
        let title = filtered ? "該当する予定がありません" : (agenda.rows.isEmpty ? "最初の予定を登録" : "\(day)の予定はまだありません")
        return DailySection(title, systemImage: "calendar.badge.plus") {
            if filtered {
                Button("絞り込みを解除") { filter(nil) }.buttonStyle(.bordered)
            } else {
                Text("曜日や祝日を選んで、繰り返す予定を作れます。")
                    .font(.subheadline).foregroundStyle(RoutinePalette.muted)
                Button("ルーティンを追加", systemImage: "plus") { add(agenda) }
                    .buttonStyle(.borderedProminent).controlSize(.large)
                    .accessibilityIdentifier("routine.empty.add")
            }
        }
        .accessibilityIdentifier("routine.empty")
    }

    private var links: some View {
        let settings = store.data["settings"]
        let train = settings["trainDelay"]
        return VStack(alignment: .leading, spacing: 8) {
            if settings["visibleFeatures"]["preset"].bool != false {
                Button("プリセット管理", systemImage: "square.stack.3d.up") { navigation.open("preset") }
                    .frame(minHeight: 44).accessibilityIdentifier("routine.presets")
            }
            if train["enabled"].bool == true, !train["monitoredLines"].items.isEmpty {
                Button("登録路線 \(train["monitoredLines"].items.count)件・遅延情報は未接続", systemImage: "tram") {
                    navigation.open("train")
                }
                .frame(minHeight: 44)
            }
        }
        .frame(maxWidth: .infinity)
        .buttonStyle(.borderless)
    }

    private func setEditing(_ value: Bool) {
        action.run { try await store.editLocal { $0["isEditMode"] = .bool(value) } }
    }

    private func filter(_ category: RoutineCategory?) {
        action.run { try await store.editLocal { $0["filterCategory"] = .string(category?.rawValue ?? "all") } }
    }

    private func add(_ agenda: RoutineAgenda) {
        form = FormItem(draft: agenda.newDraft, target: nil)
    }

    private func delete(_ target: RoutineTarget, whole: Bool) {
        action.run {
            try await store.edit { data in
                try RoutineRecords.delete(&data, on: store.today, target: target, whole: whole)
            }
        }
    }

    private func move(_ agenda: RoutineAgenda, from: Int, to: Int) {
        guard from != to else { return }
        action.run {
            try await store.edit { data in
                guard store.today == agenda.date else { throw RoutineIssue.changed }
                try RoutineRecords.move(&data, on: agenda.date, rows: agenda.visible, from: from, to: to)
            }
        }
    }
}

extension View {
    func routineListRow() -> some View {
        listRowBackground(Color.clear)
            .listRowSeparator(.hidden)
            .listRowInsets(.init(top: 6, leading: 12, bottom: 6, trailing: 12))
    }
}
