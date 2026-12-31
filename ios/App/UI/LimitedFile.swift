import Foundation

enum LimitedFile {
    enum Failure: Error { case unreadable, overLimit }

    /// ファイル提供元のサイズ情報が古くても、実際に読み込むバイト数を制限する。
    static func read(_ url: URL, limit: Int) throws -> Data {
        try Task.checkCancellation()
        guard url.isFileURL, limit > 0 else { throw Failure.unreadable }
        let info = try url.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey])
        guard info.isRegularFile == true, info.isSymbolicLink != true else { throw Failure.unreadable }
        if let size = info.fileSize, size > limit { throw Failure.overLimit }
        let file = try FileHandle(forReadingFrom: url)
        defer { try? file.close() }
        var result = Data()
        while true {
            try Task.checkCancellation()
            let remaining = limit - result.count
            let size = min(remaining, 64 * 1024) + 1
            guard let chunk = try file.read(upToCount: size), !chunk.isEmpty else { break }
            guard chunk.count <= remaining else { throw Failure.overLimit }
            result.append(chunk)
        }
        guard !result.isEmpty else { throw Failure.unreadable }
        return result
    }
}
