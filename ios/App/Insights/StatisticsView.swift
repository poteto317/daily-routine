import SwiftUI

struct StatisticsView: View {
    @Environment(DailyStore.self) private var store
    @Environment(\.dynamicTypeSize) private var size
    @State private var mode = InsightMode.week
    @State private var cursor = InsightSelection()

    var body: some View {
        GeometryReader { bounds in
            DailyPage("統計・レポート", systemImage: "chart.bar.fill") {
                InsightModePicker(mode: $mode)
                InsightPeriodBar(cursor: $cursor, period: mode.period, today: store.today)
                InsightContent(day: cursor.anchor ?? store.today, period: mode.period) { summary in
                    StatisticsReport(summary: summary, mode: mode,
                                     wide: bounds.size.width >= 720 && !size.isAccessibilitySize)
                }
            }
        }
    }
}

struct InsightModePicker: View {
    @Binding var mode: InsightMode
    @Environment(\.dynamicTypeSize) private var size

    private var picker: some View {
        Picker("表示形式", selection: $mode) {
            ForEach(InsightMode.allCases, id: \.self) { mode in
                Text(mode.label).tag(mode)
            }
        }
        .accessibilityIdentifier("statistics.mode")
    }

    var body: some View {
        if size.isAccessibilitySize {
            picker.pickerStyle(.menu).tint(DailyTheme.blue).controlSize(.large)
        } else {
            picker.pickerStyle(.segmented).frame(minHeight: 44)
        }
    }
}

struct StatisticsReport: View {
    let summary: Summary
    let mode: InsightMode
    let wide: Bool

    var body: some View {
        if mode == .category {
            CategoryChart(categories: summary.categories, wide: wide)
        } else {
            let layout = wide ? AnyLayout(HStackLayout(alignment: .top, spacing: 16))
                              : AnyLayout(VStackLayout(spacing: 18))
            layout {
                VStack(spacing: 18) {
                    StatisticsTotals(summary: summary, period: mode.period)
                    if wide, mode == .week { WeeklyGoalList(goals: summary.goals) }
                }
                .frame(maxWidth: wide ? 300 : .infinity)
                DailyRateChart(days: summary.days, period: mode.period)
                    .id(mode.rawValue + (summary.days.first?.day ?? ""))
            }
            if !wide, mode == .week { WeeklyGoalList(goals: summary.goals) }
        }
    }
}

struct StatisticsTotals: View {
    let summary: Summary
    let period: InsightPeriod

    var body: some View {
        DailySection(period.unit + "平均達成率", systemImage: "chart.line.uptrend.xyaxis") {
            RecordActions {
                Text(insightPercent(summary.average))
                    .font(.largeTitle.bold()).foregroundStyle(DailyTheme.blue)
                Text("\(summary.completed) / \(summary.total) 完了")
                    .font(.subheadline.weight(.medium))
            }
            .accessibilityElement(children: .combine)
            .accessibilityIdentifier("statistics.average")
            ProgressView(value: summary.average, total: 100).tint(DailyTheme.blue)
                .accessibilityHidden(true)
            if period == .month {
                Divider()
                extreme("最高達成日", day: summary.best, color: DailyTheme.teal)
                extreme("最低達成日", day: summary.worst, color: DailyTheme.warm)
            }
        }
    }

    private func extreme(_ label: String, day: InsightDay?, color: Color) -> some View {
        let value = day.map { "\($0.dateLabel)  \(insightPercent($0.rate))" } ?? "データなし"
        return RecordActions {
            Text(label).foregroundStyle(color).fontWeight(.semibold)
            Text(value).fixedSize(horizontal: false, vertical: true)
        }
        .font(.subheadline)
        .accessibilityElement(children: .combine)
    }
}

private struct WeeklyGoalList: View {
    let goals: [GoalProgress]

    var body: some View {
        DailySection("週間目標", systemImage: "target", tint: DailyTheme.teal) {
            if goals.isEmpty {
                Text("この週に設定された週間目標はありません。").foregroundStyle(RoutinePalette.muted)
            }
            ForEach(goals) { goal in
                if goal.id != goals.first?.id { Divider() }
                let tint = goal.remaining == 0 ? DailyTheme.teal : DailyTheme.blue
                VStack(alignment: .leading, spacing: 10) {
                    Text(goal.title).font(.headline)
                    RecordActions {
                        Text("\(goal.completed) / \(goal.target)回")
                        if goal.remaining == 0 {
                            Label("達成", systemImage: "checkmark.circle.fill")
                        } else {
                            Text("あと\(goal.remaining)回")
                        }
                    }
                    .foregroundStyle(tint).fontWeight(.semibold)
                    ProgressView(value: Double(min(goal.completed, goal.target)), total: Double(goal.target))
                        .tint(tint)
                        .accessibilityHidden(true)
                    Text("連続達成　現在 \(goal.current)週　最長 \(goal.longest)週")
                        .font(.subheadline).foregroundStyle(RoutinePalette.muted)
                }
                .accessibilityElement(children: .combine)
                .accessibilityIdentifier("statistics.goal.\(goal.id)")
            }
        }
    }
}
