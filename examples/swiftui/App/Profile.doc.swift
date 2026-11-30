import CaseKit
import SwiftUI

struct ProfileDoc: CaseDoc {
  struct Props: Codable {
    var name = "Ada Lovelace"
    var role: String? = "Engineer"
    var tags: [String] = ["maths", "engines"]
  }

  static let variants: [String: Props] = [
    "bare": .init(name: "Grace", role: nil, tags: [])
  ]

  func body(_ p: Props) -> some View {
    Profile(name: p.name, role: p.role, tags: p.tags)
  }
}
