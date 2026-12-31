import SwiftUI

struct CalendarView: View {
    @Environment(DailyStore.self) private var store
    @Environment(\.dynamicTypeSize) private var size
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var cursor = InsightSelection()

    var body: some View {
        GeometryReader { bounds in
            let wide = bounds.size.width >= 720 && !size.isAccessibilitySize
            ScrollViewReader { reader in
                DailyPage("達成カレンダー", systemImage: "calendar", subtitle: "日付を選ぶと達成記録を確認できます。") {
                    InsightPeriodBar(cursor: $cursor, period: .month, today: store.today)
                    InsightContent(day: cursor.anchor ?? store.today, period: .month) { summary in
                        AchievementCalendar(summary: summary, cursor: $cursor, wide: wide)
                    }
                }
                .onChange(of: cursor.selected) { _, selected in
                    guard selected != nil, !wide else { return }
                    withAnimation(reduceMotion ? nil : .default) { reader.scrollTo("calendar.detail") }
                }
                .onChange(of: store.today) { _, _ in
                    if cursor.anchor == nil { cursor.reset() }
                }
            }
        }
    }
}

struct AchievementCalendar: View {
    let summary: Summary
    @Binding var cursor: InsightSelection
    let wide: Bool

    private var selection: InsightDay? {
        if let selected = cursor.selected {
            return summary.days.first { $0.day == selected && !$0.isFuture }
        }
        return summary.days.first(where: \.isToday)
    }

    var body: some View {
        let layout = wide ? AnyLayout(HStackLayout(alignment: .top, spacing: 16))
                          : AnyLayout(VStackLayout(spacing: 18))
        layout {
            CalendarMonth(summary: summary, selected: selection?.day, choose: { cursor.select($0) })
                .padding(.horizontal, wide ? 0 : -10)
            Group {
                if let selection {
                    CalendarDetail(day: selection)
                        .fixedSize(horizontal: false, vertical: true)
                } else {
                    DailySection("日別の記録", systemImage: "checklist") {
                        Text(summary.days.allSatisfy(\.isFuture)
                             ? "未来の日付の記録は表示されません。"
                             : "カレンダーから日付を選んでください。")
                            .foregroundStyle(RoutinePalette.muted)
                    }
                }
            }
            .frame(maxWidth: wide ? 300 : .infinity)
            .id("calendar.detail")
        }
    }
}

private struct CalendarMonth: View {
    let summary: Summary
    let selected: String?
    let choose: (InsightDay) -> Void

    var body: some View {
        VStack(spacing: 8) {
            let offset = summary.days.first?.weekday ?? 0
            let rows = (offset + summary.days.count + 6) / 7
            VStack(spacing: 3) {
                HStack(spacing: 0) {
                    ForEach(0..<7) { weekday in
                        Text(Schedule.dayNames[weekday])
                            .font(.subheadline.bold())
                            .foregroundStyle(weekday == 0 ? RoutinePalette.red :
                                             weekday == 6 ? DailyTheme.blue : RoutinePalette.muted)
                            .frame(maxWidth: .infinity)
                    }
                }
                .padding(.vertical, 5)
                .accessibilityHidden(true)
                ForEach(0..<rows, id: \.self) { week in
                    HStack(spacing: 0) {
                        ForEach(0..<7) { column in
                            let index = week * 7 + column - offset
                            if summary.days.indices.contains(index) {
                                let day = summary.days[index]
                                CalendarCell(day: day, selected: selected == day.day) { choose(day) }
                            } else {
                                Color.clear.frame(height: 1).accessibilityHidden(true)
                            }
                        }
                    }
                }
            }
            .dynamicTypeSize(...DynamicTypeSize.accessibility1)
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 12) { legend }.fixedSize(horizontal: true, vertical: false)
                VStack(alignment: .leading, spacing: 6) { legend }
            }
            .font(.caption.bold())
            .padding(.vertical, 8)
        }
        .padding(.vertical, 8)
        .background(DailyTheme.surface, in: .rect(cornerRadius: 18))
        .overlay { RoundedRectangle(cornerRadius: 18).strokeBorder(DailyTheme.outline).allowsHitTesting(false) }
    }

    @ViewBuilder private var legend: some View {
        Label("全て達成", systemImage: "checkmark.circle.fill").foregroundStyle(DailyTheme.teal)
        Label("一部達成", systemImage: "circle.lefthalf.filled").foregroundStyle(DailyTheme.warm)
        Label("未達成", systemImage: "circle").foregroundStyle(RoutinePalette.muted)
    }
}

private struct CalendarDateStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.opacity(configuration.isPressed ? 0.7 : 1)
    }
}

struct CalendarCell: View {
    let day: InsightDay
    let selected: Bool
    let choose: () -> Void
    @ScaledMetric(relativeTo: .caption) private var height: CGFloat = 68

    private var tint: Color {
        if day.completed == 0 { return RoutinePalette.muted }
        return day.completed == day.total ? DailyTheme.teal : DailyTheme.warm
    }

    private var dateColor: Color {
        if day.isFuture { return RoutinePalette.muted }
        if day.isHoliday || day.weekday == 0 { return RoutinePalette.red }
        return day.weekday == 6 ? DailyTheme.blue : .primary
    }

    var body: some View {
        Button(action: choose) {
            VStack(spacing: 1) {
                Text("\(day.number)")
                    .font(.body.weight(day.isToday ? .heavy : .medium))
                    .underline(day.isToday)
                    .foregroundStyle(dateColor)
                if day.total > 0 {
                    Text("\(day.completed)/\(day.total)")
                        .font(.caption2.bold()).foregroundStyle(tint)
                }
                if day.pomodoros > 0 {
                    HStack(spacing: 2) {
                        Image(systemName: "timer").imageScale(.small)
                        Text("\(day.pomodoros)")
                    }
                    .font(.caption2.bold())
                    .foregroundStyle(RoutinePalette.purple)
                    .dynamicTypeSize(...DynamicTypeSize.xLarge)
                    .accessibilityHidden(true)
                }
            }
            .lineLimit(1)
            .minimumScaleFactor(0.5)
            .padding(.horizontal, 2)
            .padding(.vertical, 5)
            .frame(maxWidth: .infinity, minHeight: max(64, height), alignment: .top)
            .background {
                let shape = RoundedRectangle(cornerRadius: 10)
                shape.fill(tint.opacity(day.total > 0 ? 0.09 : 0))
                    .overlay {
                        if selected || day.isToday {
                            shape.strokeBorder(DailyTheme.blue, lineWidth: selected ? 2.5 : 1)
                        }
                    }
                    .padding(.horizontal, 1.5)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(CalendarDateStyle())
        .disabled(day.isFuture)
        .accessibilityLabel(day.spokenDate)
        .accessibilityValue(day.readout)
        .accessibilityAddTraits(selected ? .isSelected : [])
        .accessibilityIdentifier("calendar.day.\(day.day)")
    }
}

private struct CalendarDetail: View {
    let day: InsightDay

    var body: some View {
        DailySection(day.dateLabel, systemImage: "checklist") {
            if day.pomodoros > 0 {
                Label("ポモドーロ \(day.pomodoros)回", systemImage: "timer")
                    .font(.subheadline.bold()).foregroundStyle(RoutinePalette.purple)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if day.entries.isEmpty {
                Text(day.recorded || day.isToday ? "この日のルーティンはありません。" : "この日の記録はありません。")
                    .foregroundStyle(RoutinePalette.muted)
            } else {
                RecordActions {
                    Text("達成率 \(insightPercent(day.rate))").font(.title3.bold()).foregroundStyle(DailyTheme.blue)
                        .fixedSize(horizontal: false, vertical: true)
                    Text("\(day.completed) / \(day.total) 完了").font(.subheadline)
                }
                .accessibilityElement(children: .combine)
                ForEach(day.entries) { item in
                    let done = day.checked.contains(item.id)
                    Divider()
                    HStack(alignment: .top, spacing: 12) {
                        Image(systemName: done ? "checkmark.circle.fill" : "circle")
                            .font(.title3)
                            .foregroundStyle(done ? DailyTheme.teal : RoutinePalette.muted)
                            .accessibilityLabel(done ? "完了" : "未完了")
                        VStack(alignment: .leading, spacing: 4) {
                            Text(item.title).font(.body.weight(.medium))
                                .fixedSize(horizontal: false, vertical: true)
                            Text([item.start, item.category.label].filter { !$0.isEmpty }.joined(separator: " ・ "))
                                .font(.subheadline).foregroundStyle(RoutinePalette.muted)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    .accessibilityElement(children: .combine)
                    .accessibilityIdentifier("calendar.entry.\(item.id)")
                }
            }
        }
    }
}
