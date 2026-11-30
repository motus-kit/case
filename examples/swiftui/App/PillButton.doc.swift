import CaseKit
import SwiftUI

struct PillButtonDoc: CaseDoc {
  struct Props: Codable {
    var title = "Save"
    var enabled = true
    var style: PillButton.Style = .primary
  }

  static let variants: [String: Props] = [
    "danger": .init(title: "Delete", style: .danger),
    "disabled": .init(enabled: false),
    "secondary": .init(title: "Cancel", style: .secondary),
  ]

  func body(_ p: Props) -> some View {
    PillButton(title: p.title, style: p.style) { caseAction("tap", p.title) }
      .disabled(!p.enabled)
  }
}
