import SwiftUI
import XCTest
@testable import DailyRoutine

@MainActor
final class ShellTests: XCTestCase {
    func testTintReadableOnBorderedButtons() async {
        let traits = UITraitCollection(userInterfaceStyle: .light)
        XCTAssertGreaterThanOrEqual(contrast(.accentColor, Color(white: 233 / 255), traits), 4.5)
    }

    private func contrast(_ ink: Color, _ paper: Color, _ traits: UITraitCollection) -> CGFloat {
        func luminance(_ color: Color) -> CGFloat {
            var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
            XCTAssertTrue(UIColor(color).resolvedColor(with: traits).getRed(&r, green: &g, blue: &b, alpha: &a))
            XCTAssertEqual(a, 1)
            func linear(_ n: CGFloat) -> CGFloat {
                n <= 0.04045 ? n / 12.92 : pow((n + 0.055) / 1.055, 2.4)
            }
            return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
        }
        let a = luminance(ink), b = luminance(paper)
        return (max(a, b) + 0.05) / (min(a, b) + 0.05)
    }

    func testTextAndButtonColorsAcrossAppearances() async {
        for appearance in [UIUserInterfaceStyle.light, .dark] {
            for mode in [UIAccessibilityContrast.normal, .high] {
                let traits = UITraitCollection {
                    $0.userInterfaceStyle = appearance
                    $0.accessibilityContrast = mode
                }
                for paper in [DailyTheme.surface, DailyTheme.background] {
                    for ink in [DailyTheme.caption, DailyTheme.destructive, DailyTheme.blue, DailyTheme.teal] {
                        XCTAssertGreaterThanOrEqual(contrast(ink, paper, traits), 4.5)
                    }
                }
                XCTAssertGreaterThanOrEqual(contrast(.accentColor, DailyTheme.surface, traits), 4.5)
            }
        }
    }
}
