---
folder: Platforms
order: 3
---

# SwiftUI

> All of this is in the [case skill](#/d/docs/guides/agents.md) too. `npx casekit skill` teaches it to your coding agent.

Add the case repository as a Swift package, link `CaseKit`, and add `CasePlugin` as a build tool plugin. Then a doc beside a view:

```swift
// PillButton.doc.swift
import CaseKit
import SwiftUI

struct PillButtonDoc: CaseDoc {
  struct Props: Codable {
    var title = "Save"
    var enabled = true
  }

  static let variants: [String: Props] = ["disabled": .init(enabled: false)]

  func body(_ p: Props) -> some View {
    PillButton(title: p.title).disabled(!p.enabled)
  }
}
```

Show `CaseHost()` as the whole screen in a debug build, run it in a simulator, then `casekit shot --target ios --all`. Saved values show in the next shot with no rebuild.
