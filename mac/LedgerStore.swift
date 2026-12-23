import Foundation

/// The front end validates the account schema. The store enforces valid JSON,
/// private storage and compare-before-write across app launches.
struct LedgerError: LocalizedError {
    let errorDescription: String?
    init(_ message: String) { errorDescription = message }
}

final class LedgerStore {
    let directory: URL
    private var file: URL { directory.appendingPathComponent("ledger.json") }
    private var backup: URL { directory.appendingPathComponent("ledger.previous.json") }
    private var loaded = false
    private var snapshot: Data?
    private static let limit = 16 * 1024 * 1024

    init(directory: URL = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("ShareLedger", isDirectory: true)) {
        self.directory = directory
    }

    @discardableResult
    private static func validate(_ data: Data) throws -> Int? {
        guard data.count <= limit else { throw LedgerError("账本文件超过 16 MB，无法处理。") }
        guard let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              String(data: data, encoding: .utf8) != nil else {
            throw LedgerError("账本文件格式无效，请检查备份。")
        }
        return object["version"] as? Int
    }

    static func read(_ url: URL) throws -> Data {
        let handle = try FileHandle(forReadingFrom: url)
        defer { try? handle.close() }
        let data = try handle.read(upToCount: limit + 1) ?? Data()
        try validate(data)
        return data
    }

    static func export(_ text: String, to url: URL) throws {
        let data = Data(text.utf8)
        try validate(data)
        try data.write(to: url, options: .atomic)
    }

    private func current() throws -> Data? {
        do { return try Self.read(file) }
        catch CocoaError.fileReadNoSuchFile, CocoaError.fileNoSuchFile { return nil }
    }

    func load() throws -> String {
        loaded = false
        snapshot = try current()
        loaded = true
        return snapshot.map { String(decoding: $0, as: UTF8.self) } ?? ""
    }

    func save(_ text: String) throws {
        guard loaded else { throw LedgerError("还没有成功读取账本，已停止写入。") }
        let data = Data(text.utf8)
        let version = try Self.validate(data)
        let permissions: [FileAttributeKey: Any] = [.posixPermissions: 0o700]
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true, attributes: permissions)
        try FileManager.default.setAttributes(permissions, ofItemAtPath: directory.path)
        // Protect the read-compare-replace sequence even if another copy is running.
        let fd = open(directory.path, O_RDONLY | O_DIRECTORY | O_NOFOLLOW)
        guard fd >= 0 else { throw LedgerError("无法打开本地账本目录。") }
        defer { close(fd) }
        guard flock(fd, LOCK_EX | LOCK_NB) == 0 else { throw LedgerError("另一个窗口正在保存，请稍后重试。") }
        guard try current() == snapshot else {
            throw LedgerError("本地账本已被外部修改。请先导出备份，再重新打开应用。")
        }
        guard data != snapshot else { return }
        if let old = snapshot {
            // Retain the original monthly history past the next normal save.
            if version == 3, let previous = try Self.validate(old), previous == 1 || previous == 2 {
                let archive = directory.appendingPathComponent("ledger.before-v3-\(UUID().uuidString).json")
                try old.write(to: archive, options: .atomic)
            }
            try old.write(to: backup, options: .atomic)
        }
        try data.write(to: file, options: .atomic)
        snapshot = data
    }
}
