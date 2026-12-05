# SwiftUI

`examples/swiftui` is a working setup. In short:

1. Add this repository as a Swift package. Link `CaseKit` to the app target and add `CasePlugin` as its build tool plugin.
2. Put a doc beside a view:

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

3. Show `CaseHost()` as the whole screen in a debug build, then run it in a simulator and `casekit shot --target ios --all`.

Launched on its own, `CaseHost` lists your docs: tap one to see it with its variants and the actions it calls, as built into the app. While case shoots, the app shows the shot; **‹ Components** goes back to where you were.

Saved values in `Props` and `variants` show in the next shot with no rebuild. A change to the fields of `Props`, or to a component, is refused as `rebuild the app` until you do.

## Try it

```sh
cd examples/swiftui
xcodebuild -scheme Example -destination 'platform=iOS Simulator,name=iPhone 17' \
  -derivedDataPath .build -skipPackagePluginValidation build
xcrun simctl install booted .build/Build/Products/Debug-iphonesimulator/Example.app
xcrun simctl launch booted dev.motuskit.caseswiftui
casekit shot --target ios --all
casekit tree PillButton --target ios   # the accessibility tree beside the shot
```
