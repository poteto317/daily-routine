import Foundation

/// Foundation だけでは受理される末尾のカンマ・重複キーを拒否する。
/// 再帰的に J へ変換する前に深さを制限し、それ以外の構文検査は JSONDecoder に任せる。
enum JSONStructure {
    enum Failure: Error { case invalid, overLimit }

    static func decode(_ data: Data, limit: Int) throws -> J {
        guard data.count <= limit else { throw Failure.overLimit }
        let bytes = data.starts(with: [0xef, 0xbb, 0xbf]) ? data.dropFirst(3) : data
        guard String(data: bytes, encoding: .utf8) != nil, !bytes.contains(0) else { throw Failure.invalid }
        do {
            try JSONStructure.check(bytes)
            return try JSONDecoder().decode(J.self, from: bytes)
        } catch is CancellationError { throw CancellationError() }
        catch { throw Failure.invalid }
    }

    static func check(_ data: Data) throws {
        try data.withUnsafeBytes { (bytes: UnsafeRawBufferPointer) in
            var stack: [Set<String>] = []
            var index = 0
            var last: UInt8?
            var closed = false
            while index < bytes.count {
                let byte = bytes[index]
                if index.isMultiple(of: 65_536) { try Task.checkCancellation() }
                index += 1
                if isSpace(byte) { continue }
                guard !closed else { throw Failure.invalid }
                switch byte {
                case 0x7b, 0x5b: // { [
                    guard stack.count < 64 else { throw Failure.invalid }
                    stack.append([])
                case 0x7d, 0x5d: // } ]
                    guard last != 0x2c, !stack.isEmpty else { throw Failure.invalid }
                    stack.removeLast()
                    closed = stack.isEmpty
                case 0x22:
                    guard !stack.isEmpty else { throw Failure.invalid }
                    let start = index - 1
                    while index < bytes.count, bytes[index] != 0x22 {
                        index += bytes[index] == 0x5c ? 2 : 1
                    }
                    guard index < bytes.count else { throw Failure.invalid }
                    index += 1
                    let end = index
                    while index < bytes.count, isSpace(bytes[index]) { index += 1 }
                    if index < bytes.count, bytes[index] == 0x3a {
                        let key = try JSONDecoder().decode(String.self, from: Data(bytes[start..<end]))
                        guard stack[stack.count - 1].insert(key).inserted else { throw Failure.invalid }
                    }
                default:
                    guard !stack.isEmpty else { throw Failure.invalid }
                }
                last = byte
            }
            guard closed else { throw Failure.invalid }
        }
    }

    private static func isSpace(_ byte: UInt8) -> Bool {
        byte == 32 || byte == 9 || byte == 10 || byte == 13
    }
}
