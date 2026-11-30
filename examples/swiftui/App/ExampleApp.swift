import CaseKit
import SwiftUI

@main
struct ExampleApp: App {
  var body: some Scene {
    WindowGroup {
      #if DEBUG
        CaseHost()
      #else
        Text("The example only has docs.")
      #endif
    }
  }
}
