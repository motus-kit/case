import SwiftUI

/// One component in `Name.doc.swift`; `Props` holds literals only, read from source by the server.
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

public struct CaseEntry {
  let id: String
  let path: String
  let source: String
  let view: @MainActor (JSON) throws -> AnyView
  /// "default", then the doc's own, for browsing on the device.
  let variants: [String]
  /// A variant as built into the app, with no server.
  let preview: @MainActor (String) -> AnyView

  /// `defaults`: `Props()`, which only the app can call; every field has a default.
  @MainActor
  public init<D: CaseDoc>(
    _: D.Type, stem: String, path: String, source: String, defaults: @escaping () -> D.Props
  ) {
    id = D.id.isEmpty ? stem : D.id
    self.path = path
    self.source = source
    view = { AnyView(D().body(try $0.decode(D.Props.self))) }
    variants = ["default"] + D.variants.keys.filter { $0 != "default" }.sorted()
    preview = { AnyView(D().body(D.variants[$0] ?? defaults())) }
  }
}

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
