import Foundation
import ImageIO
import UniformTypeIdentifiers

enum PhotoError: LocalizedError, Equatable {
    case permission, noCamera, camera, tooLarge, unreadable, invalidRequest, unavailable, anonymous

    var errorDescription: String? {
        switch self {
        case .permission: "カメラを利用できません。設定で許可するか、写真を選んでください。"
        case .noCamera: "この端末では撮影できません。写真を選んでください。"
        case .camera: "撮影できませんでした。もう一度撮影するか、写真を選んでください。"
        case .tooLarge: "写真が大きすぎます。20 MB・5,000万画素・長辺16,384ピクセル以内の写真を選んでください。"
        case .unreadable: "写真を読み込めませんでした。別の写真を選んでください。"
        case .invalidRequest: "判定に送る内容を確認できません。項目を選び直してください。"
        case .unavailable: "この環境では写真の AI 判定を利用できません。手入力で記録できます。"
        case .anonymous: "写真の AI 判定にはメールアドレスでのログインが必要です。手入力で記録できます。"
        }
    }
}

enum PhotoProcessor {
    static let inputLimit = 20 * 1024 * 1024
    private static let outputLimit = 2 * 1024 * 1024
    private static let edge = 1_568

    static func checkSize(width: Int, height: Int) throws {
        guard (1...16_384).contains(width), (1...16_384).contains(height),
              width * height <= 50_000_000 else { throw PhotoError.tooLarge }
    }

    private static func inspect(_ data: Data) throws -> (CGImageSource, [CFString: Any]) {
        guard data.count <= inputLimit else { throw PhotoError.tooLarge }
        if data.starts(with: [0xff, 0xd8]), data.range(of: Data([0xff, 0xd9]), options: .backwards) == nil {
            throw PhotoError.unreadable
        }
        let options = [kCGImageSourceShouldCache: false] as CFDictionary
        guard !data.isEmpty, let source = CGImageSourceCreateWithData(data as CFData, options),
              let type = CGImageSourceGetType(source), UTType(type as String)?.conforms(to: .image) == true,
              CGImageSourceGetCount(source) > 0,
              let fields = CGImageSourceCopyPropertiesAtIndex(source, 0, options) as? [CFString: Any],
              let width = fields[kCGImagePropertyPixelWidth] as? Int,
              let height = fields[kCGImagePropertyPixelHeight] as? Int else { throw PhotoError.unreadable }
        try checkSize(width: width, height: height)
        return (source, fields)
    }

    /// 元の EXIF・機種名・位置情報・埋め込みサムネイルはコピーせず、補正した画素だけを描く。
    static func jpeg(from input: Data) throws -> Data {
        try Task.checkCancellation()
        let (source, _) = try inspect(input)
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: edge,
            kCGImageSourceShouldCacheImmediately: true,
        ]
        guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary),
              CGImageSourceGetStatusAtIndex(source, 0) == .statusComplete,
              image.width <= edge, image.height <= edge,
              let space = CGColorSpace(name: CGColorSpace.sRGB),
              let canvas = CGContext(data: nil, width: image.width, height: image.height, bitsPerComponent: 8,
                                     bytesPerRow: 0, space: space, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
        else { throw PhotoError.unreadable }
        try Task.checkCancellation()
        let bounds = CGRect(x: 0, y: 0, width: image.width, height: image.height)
        canvas.setFillColor(gray: 1, alpha: 1)
        canvas.fill(bounds)
        canvas.draw(image, in: bounds)
        let data = NSMutableData()
        guard let rendered = canvas.makeImage(),
              let destination = CGImageDestinationCreateWithData(data, UTType.jpeg.identifier as CFString, 1, nil)
        else { throw PhotoError.unreadable }
        let settings: [CFString: Any] = [
            kCGImageDestinationLossyCompressionQuality: 0.85,
            kCGImagePropertyJFIFDictionary: [kCGImagePropertyJFIFIsProgressive: false],
        ]
        CGImageDestinationAddImage(destination, rendered, settings as CFDictionary)
        guard CGImageDestinationFinalize(destination), (1...outputLimit).contains(data.length)
        else { throw PhotoError.unreadable }
        try Task.checkCancellation()
        return try pixelsOnly(data as Data)
    }

    /// ImageIO は描き直した sRGB にも EXIF と Photoshop の空ブロックを付ける。
    /// JPEG の APP0〜APP15 とコメントを外し、画素を表す領域は再圧縮しない。
    private static func pixelsOnly(_ data: Data) throws -> Data {
        guard data.starts(with: [0xff, 0xd8]) else { throw PhotoError.unreadable }
        var output = Data([0xff, 0xd8])
        var offset = data.startIndex + 2
        while offset + 4 <= data.endIndex, data[offset] == 0xff {
            let marker = data[offset + 1]
            let length = Int(data[offset + 2]) * 256 + Int(data[offset + 3])
            let end = offset + 2 + length
            guard length >= 2, end <= data.endIndex else { throw PhotoError.unreadable }
            if marker == 0xda { // Start of Scan
                try validateScan(data[end...])
                output.append(data[offset...])
                return output
            }
            if !(0xe0...0xef).contains(marker), marker != 0xfe {
                output.append(data[offset..<end])
            }
            offset = end
        }
        throw PhotoError.unreadable
    }

    /// 書き出した JPEG は単一スキャン。圧縮データの途中のコメントや終端以降の追記も拒否する。
    private static func validateScan(_ scan: Data) throws {
        try scan.withUnsafeBytes { (bytes: UnsafeRawBufferPointer) in
            guard bytes.count > 2, bytes[bytes.count - 2] == 0xff, bytes[bytes.count - 1] == 0xd9
            else { throw PhotoError.unreadable }
            for index in 0..<(bytes.count - 2) where bytes[index] == 0xff {
                let marker = bytes[index + 1]
                guard marker == 0 || (0xd0...0xd7).contains(marker) else { throw PhotoError.unreadable }
            }
        }
    }

    /// 呼び出し元が未加工のファイルを直接渡したときも撮影情報を送らない。
    static func encoded(_ data: Data) async throws -> String {
        try Task.checkCancellation()
        guard data.count <= outputLimit, data.starts(with: [255, 216, 255]),
              data.suffix(2) == Data([255, 217]), try pixelsOnly(data) == data else { throw PhotoError.unreadable }
        let (source, fields) = try inspect(data)
        guard CGImageSourceGetType(source) == UTType.jpeg.identifier as CFString,
              CGImageSourceGetCount(source) == 1,
              CGImageSourceGetStatusAtIndex(source, 0) == .statusComplete,
              let width = fields[kCGImagePropertyPixelWidth] as? Int, width <= edge,
              let height = fields[kCGImagePropertyPixelHeight] as? Int, height <= edge,
              fields[kCGImagePropertyGPSDictionary] == nil, fields[kCGImagePropertyExifDictionary] == nil,
              fields[kCGImagePropertyTIFFDictionary] == nil, fields[kCGImagePropertyIPTCDictionary] == nil
        else { throw PhotoError.unreadable }
        return data.base64EncodedString()
    }

    static func prepare(_ input: Data) async throws -> Data { try jpeg(from: input) }
}
