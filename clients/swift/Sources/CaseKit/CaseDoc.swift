import SwiftUI

/// Shows one component. The file is `Name.doc.swift`, and `Name` is its id.
///
/// `Props` holds literals only: the server reads them from the source and sends them to the app.
@MainActor
public protocol CaseDoc {
  associatedtype Props: Codable
  associatedtype Content: View
  /// Set it when the file name can't be the id.
  static var id: String { get }
  static var variants: [String: Props] { get }
  init()
  @ViewBuilder func body(_ p: Props) -> Content
}

extension CaseDoc {
  public static var id: String { "" }
  public static var variants: [String: Props] { [:] }
}

/// One doc as the app compiled it.
public struct CaseEntry {
  let id: String
  let path: String
  let source: String
  let view: @MainActor (JSON) throws -> AnyView

  @MainActor
  public init<D: CaseDoc>(_: D.Type, stem: String, path: String, source: String) {
    id = D.id.isEmpty ? stem : D.id
    self.path = path
    self.source = source
    view = { AnyView(D().body(try $0.decode(D.Props.self))) }
  }
}

/// What CasePlugin writes at build time.
public struct CaseRegistry {
  let url: String
  let files: [String: String]
  let docs: [CaseEntry]

  /// `files`: the sources around the docs, and a hash of each.
  public init(url: String, files: [String: String], docs: [CaseEntry]) {
    self.url = url
    self.files = files
    self.docs = docs
  }
}

/// Reports a tap or any other callback to `casekit logs`.
@MainActor
public func caseAction(_ name: String, _ args: any Encodable...) {
  CaseModel.current?.report(name, args.map { (try? JSON(of: $0)) ?? .string("\($0)") })
}
