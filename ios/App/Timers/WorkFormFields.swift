import SwiftUI

/// 保存前と履歴編集で作業名・気分・メモの入力を共有する。
struct WorkFormFields: View {
    @Binding var form: WorkForm
    let book: WorkBook
    let currentSeconds: Int?
    @FocusState private var focus: Field?
    @ScaledMetric(relativeTo: .caption) private var moodWidth: CGFloat = 58
    private enum Field { case name, memo }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("作業名（必須）").font(.headline)
            TextField("例：プロジェクト資料作成", text: $form.name)
                .textFieldStyle(.roundedBorder)
                .frame(minHeight: 44)
                .focused($focus, equals: .name)
                .submitLabel(.done)
                .accessibilityLabel("作業名")
                .accessibilityIdentifier("work.name")
            suggestions
            Divider()
            Text("作業中の気分").font(.headline)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: moodWidth), spacing: 8)], spacing: 8) {
                ForEach(WorkMood.allCases, id: \.self) { mood in
                    moodButton(mood)
                }
            }
            Text("メモ・理由（任意）").font(.headline)
            TextField("試した方法や中断した理由など", text: $form.notes, axis: .vertical)
                .lineLimit(2...8)
                .textFieldStyle(.roundedBorder)
                .frame(minHeight: 44)
                .focused($focus, equals: .memo)
                .accessibilityLabel("メモ・理由")
                .accessibilityIdentifier("work.notes")
        }
        .toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                if focus != nil {
                    Spacer()
                    Button("完了") { focus = nil }
                }
            }
        }
    }

    @ViewBuilder
    private var suggestions: some View {
        let candidates = WorkStats.suggestions(book.templates, query: form.name)
        let stats = book.matching(form)
        if book.hasInvalidTemplates {
            Label("読み取れないテンプレートがあります。", systemImage: "exclamationmark.triangle")
                .font(.footnote).foregroundStyle(DailyTheme.warm)
        }
        if !form.name.isEmpty && form.title.isEmpty {
            Text("空白以外の作業名を入力してください。").font(.subheadline).foregroundStyle(DailyTheme.warm)
        } else if !candidates.isEmpty && (focus == .name || stats == nil) {
            Text(form.name.isEmpty ? "最近使った作業" : "作業名の候補")
                .font(.subheadline.weight(.medium)).foregroundStyle(DailyTheme.caption)
            VStack(spacing: 0) {
                ForEach(Array(candidates.enumerated()), id: \.offset) { index, template in
                    if index > 0 { Divider() }
                    option(template)
                }
            }
            .padding(.horizontal, 12)
            .background(DailyTheme.background, in: .rect(cornerRadius: 12))
        } else if !form.title.isEmpty && !book.templates.contains(where: { $0["name"].string == form.title }) {
            Text("新しい作業として登録します。").font(.footnote).foregroundStyle(DailyTheme.caption)
        }
        if let stats {
            WorkTemplateSummary(stats: stats, currentSeconds: currentSeconds)
        }
    }

    private func option(_ template: J) -> some View {
        let name = template["name"].string ?? ""
        let id = template["id"].string ?? ""
        return Button {
            form.name = name
            focus = nil
        } label: {
            HStack(spacing: 6) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(verbatim: name).fontWeight(.medium)
                    if let stats = book.stats[id] {
                        Text("\(stats.count)回　最短 \(TimerText.work(Int(stats.bestDuration)))")
                            .font(.footnote).foregroundStyle(DailyTheme.caption)
                    }
                }
                Spacer(minLength: 0)
                Image(systemName: "arrow.up.left").accessibilityHidden(true)
            }
            .padding(.vertical, 8)
            .frame(minHeight: 44)
            .contentShape(Rectangle())
        }
        .buttonStyle(.borderless)
        .tint(DailyTheme.blue)
        .accessibilityHint("この作業名を使います")
    }

    private func moodButton(_ mood: WorkMood) -> some View {
        let chosen = mood == form.mood
        return Button {
            form.mood = mood
        } label: {
            VStack(spacing: 5) {
                Text(mood.emoji).font(.title2)
                Text(mood.label).font(.caption.weight(chosen ? .bold : .regular))
                    .fixedSize(horizontal: false, vertical: true)
            }
            .foregroundStyle(chosen ? DailyTheme.blue : Color.primary)
            .frame(maxWidth: .infinity, minHeight: 54)
            .padding(.vertical, 6)
            .background(chosen ? DailyTheme.blue.opacity(0.12) : DailyTheme.background, in: .rect(cornerRadius: 12))
            .overlay {
                if chosen { RoundedRectangle(cornerRadius: 12).strokeBorder(DailyTheme.blue, lineWidth: 2) }
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(mood.label)
        .accessibilityAddTraits(chosen ? .isSelected : [])
        .accessibilityIdentifier("work.mood." + mood.rawValue)
    }
}

private struct WorkTemplateSummary: View {
    let stats: WorkStats
    let currentSeconds: Int?

    var body: some View {
        VStack(alignment: .leading, spacing: 9) {
            Label("これまでの記録", systemImage: "chart.bar.fill").font(.headline)
            Text(TimerText.summary(stats)).font(.subheadline)
            if let currentSeconds {
                Text("今回　\(TimerText.work(currentSeconds))").font(.headline).foregroundStyle(DailyTheme.blue)
                if let hint = stats.hint(elapsedTime: Double(currentSeconds)) {
                    Text(hint).font(.subheadline).foregroundStyle(DailyTheme.teal)
                }
            }
            Divider()
            Text("最近の記録").font(.subheadline.weight(.medium))
            ForEach(Array(stats.recent.enumerated()), id: \.offset) { _, row in
                if let stamp = row["createdAt"].string.flatMap(LogDateMigration.instant) {
                    let day = LogText.day(JST.day(stamp), short: true)
                    Text("\(day)　\(TimerText.work(row["duration"].int ?? 0))").font(.subheadline)
                }
                if let notes = row["notes"].string, !notes.isEmpty {
                    Text(verbatim: notes).font(.footnote).foregroundStyle(DailyTheme.caption).lineLimit(3)
                }
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(DailyTheme.background, in: .rect(cornerRadius: 12))
    }
}
