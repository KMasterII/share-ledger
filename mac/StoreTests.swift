import Foundation

@main
enum StoreTests {
    static func mustFail(_ operation: () throws -> Void) {
        do { try operation(); print("Unexpected success"); exit(1) }
        catch {}
    }

    static func expect(_ result: Bool, line: Int = #line) throws {
        if !result { throw LedgerError("Unexpected result at line \(line)") }
    }

    static func main() {
        do { try run() }
        catch { print("LedgerStore test failure", error); exit(1) }
    }

    static func run() throws {
        umask(0o077)
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let file = directory.appendingPathComponent("ledger.json")
        let backup = directory.appendingPathComponent("ledger.previous.json")
        let first = #"{"name":"测试账户","sum":2234}"#
        let second = #"{"name":"测试账户","sum":848}"#
        let book = LedgerStore(directory: directory)
        let duplicate = LedgerStore(directory: directory)
        mustFail { try book.save(first) }
        let empty = try book.load()
        try expect(empty.isEmpty)
        _ = try duplicate.load()
        try book.save(first)
        mustFail { try duplicate.save(second) }
        mustFail { try book.save("bad input") }
        mustFail { try book.save("") }
        try book.save(second)
        try book.save(second)
        let loaded = try duplicate.load()
        let previous = try String(contentsOf: backup, encoding: .utf8)
        try expect(loaded == second && previous == first)
        for (url, mode) in [(directory, 0o700), (file, 0o600), (backup, 0o600)] {
            let attributes = try FileManager.default.attributesOfItem(atPath: url.path)
            try expect(attributes[.posixPermissions] as? Int == mode)
        }
        let old = #"{"version":2,"book":{"payments":[{"month":"2026-12","cents":1234}]}}"#
        let upgraded = #"{"version":3,"book":{"payments":[{"cents":1234}]}}"#
        try book.save(old)
        try book.save(upgraded)
        try book.save(#"{"version":3,"book":{"payments":[]}}"#)
        let archives = try FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)
            .filter { $0.lastPathComponent.hasPrefix("ledger.before-v3-") }
        try expect(archives.count == 1)
        try expect(try Data(contentsOf: archives[0]) == Data(old.utf8))
        try expect(try Data(contentsOf: backup) == Data(upgraded.utf8))
        let archivedAttributes = try FileManager.default.attributesOfItem(atPath: archives[0].path)
        try expect(archivedAttributes[.posixPermissions] as? Int == 0o600)
        try Data("oops".utf8).write(to: file)
        mustFail { _ = try book.load() }
        mustFail { try book.save(first) }
        let corrupt = try Data(contentsOf: file)
        try expect(corrupt == Data("oops".utf8))
        let exported = directory.appendingPathComponent("export.json")
        try LedgerStore.export(second, to: exported)
        let imported = try LedgerStore.read(exported)
        try expect(imported == Data(second.utf8))
        print("LedgerStore tests passed")
    }
}
