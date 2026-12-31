import SwiftUI

struct RoutineCard: View {
    let row: RoutineRow
    let status: RoutineAgenda.Status
    let editing: Bool
    let toggle: () -> Void
    let edit: () -> Void
    @Environment(\.dynamicTypeSize) private var size
    @ScaledMetric(relativeTo: .body) private var wide: CGFloat = 580

    private var color: Color {
        switch status {
        case .done: DailyTheme.teal
        case .overdue: DailyTheme.warm
        case .upcoming: DailyTheme.blue
        }
    }

    private var state: String {
        switch status {
        case .done: "完了"
        case .overdue: "開始時刻を超過"
        case .upcoming: "未完了"
        }
    }

    var body: some View {
        Button(action: editing ? edit : toggle) {
            ViewThatFits(in: .horizontal) {
                regular.frame(minWidth: wide)
                compact
            }
            .multilineTextAlignment(.leading)
            .padding(14)
            .background(DailyTheme.surface, in: .rect(cornerRadius: 18))
            .overlay {
                RoundedRectangle(cornerRadius: 18)
                    .strokeBorder(status == .upcoming ? DailyTheme.outline : color.opacity(0.48))
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityValue(state)
        .accessibilityHint(editing ? "タップして編集" : (status == .done ? "タップして完了を取り消す" : "タップして完了にする"))
        .accessibilityIdentifier("routine.\(editing ? "edit" : "toggle").\(row.id)")
    }

    private var regular: some View {
        HStack(spacing: 16) {
            symbol
            VStack(alignment: .leading, spacing: 4) { start; duration }
                .font(.subheadline).foregroundStyle(color).monospacedDigit()
            VStack(alignment: .leading, spacing: 6) { title; note }
                .frame(maxWidth: .infinity, alignment: .leading)
            details
            badge.foregroundStyle(color)
        }
    }

    private var compact: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center, spacing: 10) {
                symbol
                VStack(alignment: .leading, spacing: 6) {
                    time
                    title
                    if !size.isAccessibilitySize { details }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            if size.isAccessibilitySize { details }
            note
        }
    }

    private var title: some View {
        Text(row.title)
            .font(.headline)
            .strikethrough(status == .done)
            .foregroundStyle(status == .done ? color : .primary)
            .fixedSize(horizontal: false, vertical: true)
    }

    @ViewBuilder private var note: some View {
        if !row.detail.isEmpty {
            Text(row.detail).font(.subheadline).foregroundStyle(RoutinePalette.muted)
                .fixedSize(horizontal: false, vertical: true)
        }
    }

    private var symbol: some View {
        Image(systemName: editing ? "pencil.circle.fill" : (status == .done ? "checkmark.circle.fill" : "circle"))
            .font(.title.weight(.medium))
            .foregroundStyle(color)
            .frame(minWidth: 38, minHeight: 44)
            .accessibilityHidden(true)
    }

    private var time: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 8) { start; duration; Spacer(minLength: 0); badge }.fixedSize(horizontal: false, vertical: true)
            VStack(alignment: .leading, spacing: 4) { start; duration; badge }
        }
        .foregroundStyle(color)
        .font(.subheadline.weight(.semibold))
        .monospacedDigit()
    }

    private var start: some View { Text(row.start).font(.headline.bold()).fixedSize() }
    private var duration: some View { Text("\(row.duration)分").fixedSize() }

    @ViewBuilder private var badge: some View {
        if status != .upcoming {
            Text(status == .done ? "完了" : "超過")
                .font(.caption.bold())
                .padding(.vertical, 4).padding(.horizontal, 8)
                .background(color.opacity(0.12), in: .capsule)
                .fixedSize()
        }
    }

    private var details: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 12) { tags }.fixedSize()
            VStack(alignment: .leading, spacing: 6) { tags }
        }
        .labelStyle(.titleAndIcon)
        .font(.caption.weight(.medium))
        .foregroundStyle(RoutinePalette.muted)
    }

    @ViewBuilder private var tags: some View {
        Label(row.category.label, systemImage: row.category.symbol).foregroundStyle(row.category.tint)
        if let count = row.goal { Label("週\(count)回", systemImage: "target") }
        if let delay = row.notification, delay > 0 { Label("\(delay)分後", systemImage: "bell") }
    }
}
