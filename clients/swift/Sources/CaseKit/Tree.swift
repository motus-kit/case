import CoreGraphics

/// One tree line every client writes the same: `role "name" [flags] x,y wxh`.
struct TreeNode: Equatable {
  var role: String
  var name: String?
  var flags: [String] = []
  var frame: CGRect
  var children: [TreeNode] = []
}

/// What JSON.stringify gives for a string, as the web writes it.
func quote(_ s: String) -> String {
  var out = "\""
  for c in s.unicodeScalars {
    switch c {
    case "\"": out += "\\\""
    case "\\": out += "\\\\"
    case "\n": out += "\\n"
    case "\t": out += "\\t"
    default: out.unicodeScalars.append(c)
    }
  }
  return out + "\""
}

/// Boxes are points from the render rect's corner.
func treeText(_ nodes: [TreeNode], from origin: CGPoint) -> String {
  var out: [String] = []
  func walk(_ n: TreeNode, _ depth: Int) {
    let f = n.frame
    let at = [f.minX - origin.x, f.minY - origin.y, f.width, f.height].map { Int($0.rounded()) }
    let box = "\(at[0]),\(at[1]) \(at[2])x\(at[3])"
    let parts = [n.role] + [n.name.map(quote)].compactMap { $0 } + n.flags + [box]
    out.append(String(repeating: "  ", count: depth) + parts.joined(separator: " "))
    for c in n.children { walk(c, depth + 1) }
  }
  for n in nodes { walk(n, 0) }
  return out.joined(separator: "\n")
}

#if canImport(UIKit)
  import UIKit

  /// SwiftUI builds its accessibility elements only while something reads them, as XCTest does.
  /// Say we do, once, the way XCTest does; without it a fresh simulator gives an empty tree.
  @MainActor let reading: Void = {
    typealias Set = @convention(c) (Bool) -> Void
    guard let lib = dlopen("/usr/lib/libAccessibility.dylib", RTLD_NOW),
      let f = dlsym(lib, "_AXSSetAutomationEnabled")
    else { return }
    unsafeBitCast(f, to: Set.self)(true)
  }()

  /// The window's accessibility elements inside `rect`, as lines. SwiftUI says what it shows here.
  @MainActor
  func accessibilityTree(in rect: CGRect) -> String? {
    let windows = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap(\.windows)
    guard let window = windows.first(where: \.isKeyWindow) ?? windows.first else { return nil }
    func children(_ o: NSObject) -> [NSObject] {
      if let e = o.accessibilityElements { return e.compactMap { $0 as? NSObject } }
      let n = o.accessibilityElementCount()
      if n != NSNotFound, n > 0 {
        return (0..<n).compactMap { o.accessibilityElement(at: $0) as? NSObject }
      }
      return (o as? UIView)?.subviews ?? []
    }
    func nodes(_ o: NSObject) -> [TreeNode] {
      if o.accessibilityElementsHidden { return [] }
      if let v = o as? UIView, v.isHidden || v.alpha == 0 { return [] }
      guard o.isAccessibilityElement else { return children(o).flatMap(nodes) }
      let f = window.convert(o.accessibilityFrame, from: window.screen.coordinateSpace)
      guard rect.contains(CGPoint(x: f.midX, y: f.midY)) else { return [] }
      return [node(o, f)].compactMap { $0 }
    }
    return treeText(nodes(window), from: rect.origin)
  }

  @MainActor
  private func node(_ o: NSObject, _ frame: CGRect) -> TreeNode? {
    let t = o.accessibilityTraits
    let words = { (s: String?) in (s ?? "").split(whereSeparator: \.isWhitespace).joined(separator: " ") }
    let label = words(o.accessibilityLabel)
    let value = o.accessibilityValue ?? ""
    var toggle = false
    if #available(iOS 17, *) { toggle = t.contains(.toggleButton) }
    let field = o is UITextField || o is UITextView || t.contains(.searchField)
    let roles: [(Bool, String)] = [
      (field, "textbox"), (toggle, "switch"), (t.contains(.button) || t.contains(.keyboardKey), "button"),
      (t.contains(.link), "link"), (t.contains(.header), "heading"), (t.contains(.image), "image"),
      (t.contains(.adjustable), "slider"), (!label.isEmpty, "text"),
    ]
    guard let role = roles.first(where: \.0)?.1 else { return nil }
    let name = label.isEmpty ? words((o as? UITextField)?.placeholder) : label
    var flags: [String] = []
    if t.contains(.notEnabled) { flags.append("disabled") }
    if toggle && value == "1" { flags.append("checked") }
    if t.contains(.selected) { flags.append("selected") }
    if role == "textbox" || role == "slider", !value.isEmpty { flags.append("value \(quote(value))") }
    return TreeNode(role: role, name: name.isEmpty ? nil : name, flags: flags, frame: frame)
  }
#endif
