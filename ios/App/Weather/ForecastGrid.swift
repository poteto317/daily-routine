import SwiftUI

/// 日数と時間数の上限はそれぞれ 7、24 件。全行の高さを実測し、文字拡大・改行時も余白を一定にする。
struct ForecastGrid: Layout {
    let minimum: CGFloat
    let spacing: CGFloat

    private struct Row {
        let cells: Range<Int>
        let width: CGFloat
        let height: CGFloat
    }

    func dimensions(for proposed: CGFloat, cells: Int) -> (width: CGFloat, columns: Int) {
        // SwiftUI が最大幅を探索する際の巨大な提案も DailyPage の上限に収めてから整数に変換する。
        let width = max(0, min(880, proposed.isFinite ? proposed : minimum))
        let capacity = (width + spacing) / (minimum + spacing)
        let columns = max(1, min(CGFloat(cells), capacity))
        return (width, Int(columns))
    }

    private func measure(_ layout: (width: CGFloat, columns: Int), _ views: Subviews) -> [Row] {
        let count = layout.columns
        let cellWidth = max(0, (layout.width + spacing) / CGFloat(count) - spacing)
        let proposal = ProposedViewSize(width: cellWidth, height: nil)
        return stride(from: 0, to: views.count, by: count).map { start in
            let cells = start..<min(start + count, views.count)
            let height = cells.map { views[$0].sizeThatFits(proposal).height }.max() ?? 0
            return Row(cells: cells, width: cellWidth, height: height)
        }
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let layout = dimensions(for: proposal.width ?? minimum, cells: subviews.count)
        let rows = measure(layout, subviews)
        let gaps = CGFloat(max(0, rows.count - 1)) * spacing
        return CGSize(width: layout.width, height: rows.reduce(gaps) { $0 + $1.height })
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var y = bounds.minY
        let layout = dimensions(for: bounds.width, cells: subviews.count)
        for row in measure(layout, subviews) {
            let size = ProposedViewSize(width: row.width, height: row.height)
            for (column, i) in row.cells.enumerated() {
                let x = bounds.minX + CGFloat(column) * (row.width + spacing)
                subviews[i].place(at: CGPoint(x: x, y: y), anchor: .topLeading, proposal: size)
            }
            y += row.height + spacing
        }
    }
}
