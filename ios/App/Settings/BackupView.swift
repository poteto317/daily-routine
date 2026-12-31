import SwiftUI

struct BackupView: View {
    @Environment(DailyStore.self) private var store
    @State private var restoring = false
    @State private var outgoing = Set(BackupGroup.allCases)
    @State private var incoming = Set(BackupGroup.allCases)

    var body: some View {
        let selection = restoring ? $incoming : $outgoing
        let groups = selection.wrappedValue
        let keys = BackupGroup.allCases.filter(groups.contains).map(\.rawValue).joined(separator: "-")
        DailyPage("バックアップ", systemImage: "externaldrive",
                  subtitle: store.isLocalOnly ? "端末版の記録をファイルに保存・復元します。" : "このアカウントの記録を保存・復元します。") {
            Picker("操作", selection: $restoring) {
                Text("書き出し").tag(false)
                Text("取り込み").tag(true)
            }
            .pickerStyle(.segmented)
            Text(restoring
                 ? "選んだ範囲でファイルに含まれる項目を置き換えます。空の一覧も反映します。先に今の記録を保存してください。"
                 : "JSON ファイルは暗号化されません。アプリの外の、安全な場所に保管してください。")
                .foregroundStyle(DailyTheme.warm)
            DailySection("対象のデータ", systemImage: "checklist") {
                RecordActions {
                    Button("すべて選択") { selection.wrappedValue = Set(BackupGroup.allCases) }
                    Button("すべて解除") { selection.wrappedValue = [] }
                }
                .buttonStyle(.bordered).controlSize(.large)
                ForEach(BackupGroup.allCases) { group in
                    Toggle(group.label, isOn: Binding(get: { groups.contains(group) }, set: { enabled in
                        if enabled { selection.wrappedValue.insert(group) }
                        else { selection.wrappedValue.remove(group) }
                    }))
                    .frame(minHeight: 44)
                    .accessibilityIdentifier("backup." + group.id)
                    if group == .records {
                        Text("ジャーナル、業務日誌、体重、運動、食事、ポモドーロ、作業")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                }
            }
            DailySection("選択中 \(groups.count) / \(BackupGroup.allCases.count)", systemImage: "doc.text") {
                if groups.isEmpty {
                    Text("項目を選んでください。")
                } else if !restoring && groups == [.progress] && store.data["dailyProgress"] == .null {
                    Text("書き出せる進捗がありません。")
                } else if restoring {
                    JSONFileControls(name: "daily-routine.json", context: "import-" + keys, prepareImport: { file in
                        let plan = try Backup.prepare(file, groups: groups)
                        return JSONRestore(plan.summary) { data in try plan.apply(to: &data) }
                    })
                } else {
                    JSONFileControls(name: "daily-routine-\(keys)-\(store.today).json", context: "export-" + keys,
                                     export: { try Backup.export(store.data, groups: groups) })
                }
                Text("上限 32 MB。地点、通知ログ、実行中のタイマー、テスト結果、アカウント情報は含みません。")
                    .font(.footnote).foregroundStyle(.secondary)
            }
        }
    }
}
