import Charts
import SwiftUI

struct DailyRateChart: View {
    let days: [InsightDay]
    let period: InsightPeriod
    @State private var picked: Int?
    @Environment(\.dynamicTypeSize) private var size

    private var selection: Int {
        picked ?? days.firstIndex(where: \.isToday) ?? days.firstIndex { $0.total > 0 } ?? 0
    }

    private var chartSelection: Binding<Double?> {
        Binding(get: { Double(selection + 1) }, set: { value in
            guard let value, value.isFinite, let tick = Int(exactly: value.rounded()),
                  (1...days.count).contains(tick), !days[tick - 1].isFuture else { return }
            picked = tick - 1
        })
    }

    var body: some View {
        DailySection("日別の達成率", systemImage: period == .week ? "chart.bar.fill" : "chart.xyaxis.line") {
            if days.allSatisfy({ $0.total == 0 }) {
                Text(days.allSatisfy(\.isFuture)
                     ? "未来の日付の記録は表示されません。" : "この期間に集計できる予定はありません。")
                    .foregroundStyle(RoutinePalette.muted)
            } else {
                GeometryReader { geometry in
                    let width = max(12, min(38, (geometry.size.width - 44) / 7 * 0.62))
                    graph(barWidth: width)
                }
                .frame(height: 196)
                controls
                Divider()
                DisclosureGroup {
                    ForEach(days.indices, id: \.self) { index in
                        let day = days[index]
                        if !day.isFuture {
                            Button { picked = index } label: {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(day.dateLabel).fontWeight(.medium)
                                    Text(day.readout).font(.subheadline).foregroundStyle(RoutinePalette.muted)
                                }
                                .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                                .padding(.vertical, 6)
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            .accessibilityAddTraits(index == selection ? .isSelected : [])
                            .accessibilityIdentifier("statistics.day.\(day.day)")
                        }
                    }
                } label: {
                    Text("日別の一覧")
                        .fontWeight(.semibold)
                        .foregroundStyle(DailyTheme.blue)
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(minHeight: 44)
                }
                .tint(DailyTheme.blue)
            }
        }
    }

    private func graph(barWidth: CGFloat) -> some View {
        Chart {
            ForEach(days.indices, id: \.self) { index in
                let day = days[index]
                if day.total > 0 { marks(day, index: index, width: barWidth) }
            }
            RuleMark(x: .value("選択日", Double(selection + 1)))
                .lineStyle(StrokeStyle(lineWidth: 1, dash: [4, 3]))
                .foregroundStyle(RoutinePalette.muted)
                .accessibilityHidden(true)
        }
        .chartXScale(domain: 0.5...(Double(days.count) + 0.5))
        .chartYScale(domain: 0...100)
        .chartXSelection(value: chartSelection)
        .chartXAxis(.hidden)
        .chartOverlay { chart in
            GeometryReader { geometry in
                if let frame = chart.plotFrame {
                    let plot = geometry[frame]
                    let ticks = period == .week ? [1, 2, 3, 4, 5, 6, 7] : [1, 8, 15, 22, days.count]
                    ForEach(ticks, id: \.self) { tick in
                        if let x = chart.position(forX: Double(tick)) {
                            let day = days[tick - 1]
                            Text(period == .week ? Schedule.dayNames[day.weekday] : "\(tick)")
                                .font(.caption2.weight(.medium))
                                .foregroundStyle(day.isHoliday || day.isWeekend ? RoutinePalette.red : RoutinePalette.muted)
                                .position(x: plot.minX + x, y: plot.maxY + 13)
                        }
                    }
                }
            }
            .allowsHitTesting(false)
            .accessibilityHidden(true)
        }
        .chartYAxis {
            AxisMarks(position: .leading, values: [0, 50, 100]) { value in
                AxisGridLine()
                AxisValueLabel {
                    if let number = value.as(Int.self) {
                        Text("\(number)%").foregroundStyle(RoutinePalette.muted)
                    }
                }
            }
        }
        .padding(.bottom, 24)
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .accessibilityIdentifier("statistics.chart")
    }

    @ChartContentBuilder private func marks(_ day: InsightDay, index: Int, width: CGFloat) -> some ChartContent {
        let x = Double(index + 1)
        if period == .week {
            BarMark(x: .value("日", x), y: .value("達成率", day.rate), width: .fixed(width))
                .foregroundStyle(index == selection ? DailyTheme.blue : DailyTheme.teal)
                .cornerRadius(4)
                .accessibilityLabel(Text(day.spokenDate))
                .accessibilityValue(Text(day.readout))
        } else {
            LineMark(x: .value("日", x), y: .value("達成率", day.rate))
                .foregroundStyle(DailyTheme.blue)
                .lineStyle(StrokeStyle(lineWidth: 2))
                .accessibilityLabel(Text(day.spokenDate))
                .accessibilityValue(Text(day.readout))
        }
        if period == .month || day.completed == 0 {
            PointMark(x: .value("日", x), y: .value("達成率", day.rate))
                .symbolSize(index == selection ? 80 : 22)
                .foregroundStyle(DailyTheme.blue)
                .accessibilityHidden(true)
        }
    }

    @ViewBuilder private var controls: some View {
        let day = days[selection]
        let detail = VStack(spacing: 5) {
            Text(day.dateLabel).font(.headline)
            Text(day.readout).font(.subheadline).foregroundStyle(RoutinePalette.muted)
        }
        .multilineTextAlignment(.center)
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("statistics.selectedDay")
        if size.isAccessibilitySize { detail }
        HStack(spacing: 4) {
            step(-1)
            if size.isAccessibilitySize { Spacer() } else { detail }
            step(1)
        }
    }

    private func step(_ distance: Int) -> some View {
        let next = selection + distance
        let enabled = days.indices.contains(next) && !days[next].isFuture
        return Button { picked = next } label: {
            Image(systemName: distance < 0 ? "chevron.left" : "chevron.right")
                .frame(minWidth: 44, minHeight: 44).contentShape(Rectangle())
        }
        .tint(DailyTheme.blue)
        .accessibilityLabel(distance < 0 ? "前の日" : "次の日")
        .accessibilityIdentifier(distance < 0 ? "statistics.previousDay" : "statistics.nextDay")
        .disabled(!enabled)
    }
}
