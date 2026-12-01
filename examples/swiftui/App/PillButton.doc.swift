import CaseKit
import SwiftUI

struct PillButtonDoc: CaseDoc {
  struct Props: Codable {
    /// What tapping does, as a verb.
    var title = "Save"
    /// Off while the action can't run.
    var enabled = true
    /// `secondary` beside a main button, `danger` for what can't be undone.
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
