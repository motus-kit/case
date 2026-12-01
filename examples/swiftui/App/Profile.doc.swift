import CaseKit
import SwiftUI

struct ProfileDoc: CaseDoc {
  struct Props: Codable {
    /// Full name; the first letter fills the circle.
    var name = "Ada Lovelace"
    /// Hidden when empty.
    var role: String? = "Engineer"
    /// A few words each.
    var tags: [String] = ["maths", "engines"]
  }

  static let variants: [String: Props] = [
    "bare": .init(name: "Grace", role: nil, tags: []),
    "many tags": .init(tags: ["maths", "engines", "poetry", "music"]),
  ]

  func body(_ p: Props) -> some View {
    Profile(name: p.name, role: p.role, tags: p.tags)
  }
}
