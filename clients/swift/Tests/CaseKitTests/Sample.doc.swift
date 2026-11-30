import CaseKit
import SwiftUI

struct SampleDoc: CaseDoc {
  struct Props: Codable {
    var title = "Say \"hi\" \\ bye"
    var count: Int? = 2
  }
  static let variants: [String: Props] = ["long": .init(title: "Longer")]
  func body(_ p: Props) -> some View { Text(p.title) }
}
