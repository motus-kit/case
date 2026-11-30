// CaseGen <output> <folder> <source>…: writes the registry of an app's docs.
import CryptoKit
import Foundation

let args = CommandLine.arguments
// Two targets can share a file, and a dictionary literal can't.
let sources = Set(args.dropFirst(3)).sorted()

func realPath(_ path: String) -> String {
  guard let p = realpath(path, nil) else { return path }
  defer { free(p) }
  return String(cString: p)
}

/// The nearest folder with a case config, or the one we started from.
func projectRoot(_ start: String) -> String {
  var dir = start
  while true {
    for name in ["case.config.tsx", "case.config.ts"]
    where FileManager.default.fileExists(atPath: "\(dir)/\(name)") { return dir }
    let up = (dir as NSString).deletingLastPathComponent
    if up == dir || up.isEmpty { return start }
    dir = up
  }
}

/// As the server picks it (packages/server/src/config.ts).
func autoPort(_ root: String) -> UInt32 {
  var h: UInt32 = 5381
  for c in root.utf16 { h = (h &* 33) ^ UInt32(c) }
  return 41000 + h % 1000
}

func literal(_ s: String) -> String {
  let escaped = s.unicodeScalars.map { c in
    switch c {
    case "\\": "\\\\"
    case "\"": "\\\""
    case "\n": "\\n"
    default: c.value < 32 ? "\\u{\(String(c.value, radix: 16))}" : String(c)
    }
  }
  return "\"\(escaped.joined())\""
}

let root = projectRoot(realPath(args[2]))
var files: [String] = []
var docs: [String] = []
for file in sources {
  guard let text = try? String(contentsOfFile: file, encoding: .utf8) else { continue }
  let full = realPath(file)
  let path = full.hasPrefix("\(root)/") ? String(full.dropFirst(root.count + 1)) : full
  let name = (file as NSString).lastPathComponent
  if name.hasSuffix(".doc.swift") {
    let declared = /(?m)^\s*(?:(?:public|internal|fileprivate|@\w+)\s+)*struct\s+(\w+)\s*:[^{]*\bCaseDoc\b/
    // The server names the problem in a doc without one.
    guard let type = text.firstMatch(of: declared)?.1 else { continue }
    let stem = name.dropLast(".doc.swift".count)
    docs.append(
      "      CaseEntry(\(type).self, stem: \(literal(String(stem))), path: \(literal(path)), source: \(literal(text))),")
  } else {
    let hash = SHA256.hash(data: Data(text.utf8)).map { String(format: "%02x", $0) }.joined().prefix(12)
    files.append("      \(literal(path)): \"\(hash)\",")
  }
}

let text = """
  // Written by case. Do not edit.
  #if DEBUG
  import CaseKit
  import SwiftUI

  extension CaseHost {
    @MainActor
    init(url: String? = nil, background: Color = .white) {
      let files: [String: String] = [
  \(files.isEmpty ? "      :" : files.joined(separator: "\n"))
      ]
      let docs: [CaseEntry] = [
  \(docs.joined(separator: "\n"))
      ]
      let url = url ?? "http://127.0.0.1:\(autoPort(root))"
      self.init(registry: CaseRegistry(url: url, files: files, docs: docs), background: background)
    }
  }
  #endif

  """
try text.write(toFile: args[1], atomically: true, encoding: .utf8)
