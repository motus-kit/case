import XCTest

@testable import CaseKit

@MainActor
final class RegistryTests: XCTestCase {
  func testPlugin() throws {
    _ = CaseHost()
    let folder = URL(filePath: #filePath).deletingLastPathComponent()
    let source = try String(contentsOf: folder.appending(path: "Sample.doc.swift"), encoding: .utf8)
    let doc = CaseEntry(SampleDoc.self, stem: "Sample", path: "Sample.doc.swift", source: source,
      defaults: { SampleDoc.Props() })
    XCTAssertEqual(doc.variants, ["default", "long"])
    XCTAssertEqual(doc.id, "Sample")
    _ = try doc.view(.object(["title": .string("x"), "count": .null]))
    XCTAssertThrowsError(try doc.view(.object(["title": .number(1)]))) {
      XCTAssertEqual(($0 as? DecodingError)?.problem, "title: expected string")
    }
  }
}
