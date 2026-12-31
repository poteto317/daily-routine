import SwiftUI

enum DailyTheme {
    static let blue = dynamic(0x3455C4, 0xB6C8FF)
    static let teal = dynamic(0x006E66, 0x77DDCF)
    static let warm = dynamic(0x915005, 0xFFBF78)
    static let caption = dynamic(0x49546B, 0xC3CDE3)
    static let destructive = dynamic(0xAE2036, 0xFFA5AC)
    static let background = dynamic(0xF4F6FD, 0x0E1422)
    static let surface = dynamic(0xFFFFFF, 0x192235)
    static let outline = dynamic(0xDAE2F3, 0x33405C)

    static func scheme(_ preference: String?) -> ColorScheme? {
        switch preference {
        case "light": .light
        case "dark": .dark
        default: nil
        }
    }

    private static func dynamic(_ light: Int, _ dark: Int) -> Color {
        Color(uiColor: UIColor { traits in
            let hex = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat((hex >> 16) & 255) / 255, green: CGFloat((hex >> 8) & 255) / 255,
                           blue: CGFloat(hex & 255) / 255, alpha: 1)
        })
    }
}

struct DailyHeading: View {
    let title: String
    let systemImage: String
    var subtitle: String?
    var tint = DailyTheme.blue
    @ScaledMetric(relativeTo: .title2) private var iconWidth: CGFloat = 52

    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            Image(systemName: systemImage)
                .font(.title2.weight(.semibold))
                .foregroundStyle(tint)
                .frame(width: iconWidth, height: iconWidth)
                .background(tint.opacity(0.12), in: .rect(cornerRadius: 16))
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                Text(title)
                    .font(.title.bold())
                    .accessibilityAddTraits(.isHeader)
                if let subtitle {
                    Text(subtitle).font(.subheadline).foregroundStyle(DailyTheme.caption)
                }
            }
            .fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct DailyPage<Content: View>: View {
    private let heading: DailyHeading
    private let content: Content

    init(_ title: String, systemImage: String, subtitle: String? = nil, tint: Color = DailyTheme.blue,
         @ViewBuilder content: () -> Content) {
        heading = DailyHeading(title: title, systemImage: systemImage, subtitle: subtitle, tint: tint)
        self.content = content()
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                heading
                content
            }
            .monospacedDigit()
            .frame(maxWidth: 880, alignment: .leading)
            .padding()
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(DailyTheme.background)
        .navigationBarTitleDisplayMode(.inline)
    }
}

struct DailySection<Content: View>: View {
    private let title: String
    private let systemImage: String?
    private let tint: Color
    private let content: Content

    init(_ title: String, systemImage: String? = nil, tint: Color = DailyTheme.blue,
         @ViewBuilder content: () -> Content) {
        self.title = title
        self.systemImage = systemImage
        self.tint = tint
        self.content = content()
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 8) {
                if let systemImage {
                    Image(systemName: systemImage).foregroundStyle(tint).accessibilityHidden(true)
                }
                Text(title)
            }
            .font(.headline)
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(DailyTheme.surface, in: .rect(cornerRadius: 18))
        .overlay { RoundedRectangle(cornerRadius: 18).strokeBorder(DailyTheme.outline).allowsHitTesting(false) }
    }
}

/// 狭い幅や大きい文字ではボタンを縦に並べ、ラベルの省略を避ける。
struct RecordActions<Content: View>: View {
    @ViewBuilder let content: () -> Content

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 12) { content() }.fixedSize(horizontal: true, vertical: false)
            VStack(alignment: .leading, spacing: 8) { content() }
        }
        // Form は自動スタイルでアイコンだけに縮めるため、幅の判定前に両方を指定する。
        .labelStyle(.titleAndIcon)
        .fixedSize(horizontal: false, vertical: true)
        .controlSize(.large)
    }
}

extension View {
    /// 暗い画面の明るいアクセント色には濃い文字を合わせる。
    func dailyProminent() -> some View {
        buttonStyle(.borderedProminent).foregroundStyle(DailyTheme.surface)
    }
}
