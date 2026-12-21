// Written by `pnpm gen` from packages/core/src/contract.ts. Do not edit.
import Foundation

enum CaseRPC {
  static let protocolVersion = 1

  enum Appearance: String, Codable {
    case light
    case dark
  }

  struct ClientAction: CaseNote {
    static let method = "client.action"
    var ref: DocRef
    var name: String
    var args: [JSON]
  }

  struct ClientHello: CaseCall {
    typealias Result = ClientHelloResult
    static let method = "client.hello"
    var target: Target
    var role: ClientHelloRole
    var device: String?
    var rev: String
    var `protocol`: Int
    var files: [String: String]?
    var docs: [String: String]?
  }

  struct ClientHelloResult: Codable {
    var id: String
    var rev: String
    var overrides: [String: [String: JSON]]
  }

  enum ClientHelloRole: String, Codable {
    case capture
    case viewer
  }

  struct ClientLog: CaseNote {
    static let method = "client.log"
    var level: LogLevel
    var msg: String
  }

  struct ClientReloaded: CaseNote {
    static let method = "client.reloaded"
    var rev: String
    var files: [String: String]?
  }

  struct Diff: Codable {
    var ratio: Double
    var pixels: Int?
    var path: String?
    var side: String?
    var crop: String?
    var box: Rect?
    var boxes: [Rect]?
    var was: [Int]?
    var now: [Int]?
    var since: String?
  }

  struct DocRef: Codable {
    var id: String
    var variant: String?
  }

  struct DocsChanged: CaseNote {
    static let method = "docs.changed"
    var ids: [String]
  }

  struct ErrorInfo: Codable {
    var code: Int
    var message: String
    var at: String?
    var stack: String?
    var componentStack: String?
  }

  enum LogLevel: String, Codable {
    case error
    case warn
    case info
    case debug
  }

  struct PagesChanged: CaseNote {
    static let method = "pages.changed"
    var paths: [String]
  }

  struct PropsChanged: CaseNote {
    static let method = "props.changed"
    var ref: DocRef
    var props: [String: JSON]
  }

  struct Rect: Codable {
    var x: Double
    var y: Double
    var width: Double
    var height: Double
  }

  struct Reload: CaseNote {
    static let method = "reload"
    var rev: String
  }

  struct Render: CaseCall {
    typealias Result = RenderResult
    static let method = "render"
    var ref: DocRef
    var props: [String: JSON]?
    var width: Double?
    var appearance: Appearance?
    var screen: Bool?
  }

  struct RenderError: Codable {
    var message: String
    var stack: String?
    var componentStack: String?
  }

  struct RenderResult: Codable {
    var rect: Rect
    var scale: Double
    var rev: String
    var settle: Int
    var error: RenderError?
    var tree: String?
  }

  struct Shot: Codable {
    var ref: String
    var target: Target
    var status: ShotStatus
    var client: String?
    var device: String?
    var session: String?
    var appearance: Appearance?
    var env: String?
    var path: String?
    var size: [Int]?
    var sha: String?
    var rev: String?
    var overrides: Bool?
    var time: String?
    var ms: Int?
    var timing: Timing?
    var reason: String?
    var error: ErrorInfo?
    var baseline: String?
    var diff: Diff?
    var tree: ShotTree?
  }

  struct ShotDone: CaseNote {
    static let method = "shot.done"
    var shot: Shot
    var req: String
  }

  enum ShotStatus: String, Codable {
    case shot
    case same
    case cached
    case skip
    case error
  }

  struct ShotTree: Codable {
    var path: String
    var changes: [String]?
  }

  struct Show: CaseNote {
    static let method = "show"
    var ref: DocRef
  }

  struct Snapshot: CaseCall {
    typealias Result = Data
    static let method = "snapshot"
    var rect: Rect
    var maxEdge: Int
  }

  enum Target: String, Codable {
    case web
    case reactNative = "react-native"
    case ios
    case android
  }

  struct Timing: Codable {
    var wait: Int
    var render: Int
    var settle: Int
    var capture: Int
    var encode: Int
  }
}
