import SwiftUI

struct TrainView: View {
    @Environment(DailyStore.self) private var store
    @State private var adding = false
    @State private var saving = false
    @State private var problem: String?

    var body: some View {
        let settings = try? TrainSettings(store.data)
        DailyPage("電車遅延通知", systemImage: "tram.fill", subtitle: "通勤・通学に使う路線を管理します。",
                  tint: DailyTheme.teal) {
            DailySection("通知の設定", systemImage: "bell", tint: DailyTheme.teal) {
                Text("運行情報は未接続です。設定は保存できますが、遅延情報の表示と通知は利用できません。")
                    .font(.subheadline)
                    .padding(12).background(DailyTheme.teal.opacity(0.08), in: .rect(cornerRadius: 12))
                if let settings {
                    Toggle("遅延通知を有効にする", isOn: Binding(get: { settings.enabled }, set: { value in
                        toggle(value, expected: settings.enabled)
                    }))
                    .disabled(saving || !store.isCurrent)
                    .accessibilityIdentifier("train.enabled")
                    if !settings.enabled && !settings.registered.isEmpty {
                        Text("オフにしても登録した\(settings.registered.count)路線は残ります。")
                            .font(.subheadline).foregroundStyle(.secondary)
                    }
                } else {
                    Text(TrainSettings.Problem.invalid.localizedDescription).foregroundStyle(.red)
                }
                if saving { ProgressView("保存中…") }
                if let problem { Text(problem).foregroundStyle(.red) }
            }
            if let settings, settings.enabled { registered(settings).disabled(saving) }
        }
        .sheet(isPresented: $adding) { TrainLinePicker() }
    }

    private func registered(_ settings: TrainSettings) -> some View {
        let used = Set(settings.registered.compactMap { $0["lineId"].string })
        let canAdd = TrainSettings.lines.contains { !used.contains($0.id) }
        return DailySection("登録路線　\(settings.registered.count)件", systemImage: "tram", tint: DailyTheme.teal) {
            if settings.registered.isEmpty {
                Text("まだ路線が登録されていません。利用する路線を追加してください。")
                    .foregroundStyle(.secondary)
            }
            ForEach(settings.registered.map(RegisteredTrain.init)) { row in
                ViewThatFits(in: .horizontal) {
                    HStack {
                        row.label.fixedSize(horizontal: true, vertical: false)
                        Spacer(minLength: 12)
                        remove(row).fixedSize()
                    }
                    VStack(alignment: .leading, spacing: 4) { row.label; remove(row) }
                }
                Divider()
            }
            Button(canAdd ? "路線を追加" : "すべて登録済み", systemImage: "plus") { adding = true }
                .buttonStyle(.borderedProminent).controlSize(.large).disabled(!canAdd)
                .accessibilityIdentifier("train.add")
        }
    }

    private func remove(_ row: RegisteredTrain) -> some View {
        DeleteRecordButton(row.name, message: "\(row.company)の「\(row.name)」を登録路線から削除します。") {
            try await store.edit { data in try TrainSettings.unregister(row.value, in: &data) }
        }
    }

    private func toggle(_ enabled: Bool, expected: Bool) {
        guard !saving else { return }
        saving = true
        problem = nil
        Task {
            defer { saving = false }
            do {
                try await store.edit { data in try TrainSettings.setEnabled(enabled, expected: expected, in: &data) }
            } catch {
                problem = (error as? LocalizedError)?.errorDescription ?? "設定を保存できませんでした。"
            }
        }
    }
}

private struct RegisteredTrain: Identifiable {
    let value: J
    var id: String { value["lineId"].string ?? "" }
    var company: String { value["company"].string ?? "" }
    var name: String { value["lineName"].string ?? "" }

    var label: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(name).font(.headline)
            Text(company).font(.subheadline).foregroundStyle(.secondary)
            let sections = value["sections"].items.compactMap(\.string)
            if !sections.isEmpty { Text(sections.joined(separator: "、")).font(.caption) }
        }
    }
}

private struct TrainLinePicker: View {
    @Environment(DailyStore.self) private var store
    @State private var selection: String?

    var body: some View {
        let settings = try? TrainSettings(store.data)
        let used = Set(settings?.registered.compactMap { $0["lineId"].string } ?? [])
        let canSave = settings?.enabled == true && selection.map { !used.contains($0) } == true
        RecordEditor("路線を追加", isDirty: selection != nil, canSave: canSave, save: {
            guard let id = selection else { throw TrainSettings.Problem.unknown }
            try await store.edit { data in try TrainSettings.register(id, in: &data) }
        }) {
            if settings?.enabled != true {
                Text("設定が変わりました。戻って確認してください。").foregroundStyle(.red)
            }
            ForEach(["JR東日本", "東京メトロ", "東急電鉄"], id: \.self) { company in
                Section(company) {
                    ForEach(TrainSettings.lines.filter { $0.company == company }) { line in
                        let registered = used.contains(line.id)
                        Button {
                            selection = line.id
                        } label: {
                            HStack(spacing: 12) {
                                Image(systemName: line.id == selection ? "checkmark.circle.fill" : "circle")
                                    .accessibilityHidden(true)
                                Text(line.name).foregroundStyle(.primary)
                                Spacer(minLength: 0)
                                if registered { Text("登録済み").font(.caption) }
                            }
                            .frame(minHeight: 44)
                        }
                        .disabled(registered || settings?.enabled != true)
                        .accessibilityAddTraits(line.id == selection ? .isSelected : [])
                        .accessibilityIdentifier("train.line.\(line.id)")
                    }
                }
            }
        }
    }
}
