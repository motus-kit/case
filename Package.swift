// swift-tools-version: 6.1
import PackageDescription

let package = Package(
  name: "case",
  // macOS is for `swift test`; case shoots iOS.
  platforms: [.iOS(.v16), .macOS(.v13)],
  products: [
    .library(name: "CaseKit", targets: ["CaseKit"]),
    .plugin(name: "CasePlugin", targets: ["CasePlugin"]),
  ],
  targets: [
    .target(name: "CaseKit", path: "clients/swift/Sources/CaseKit"),
    .executableTarget(name: "CaseGen", path: "clients/swift/Sources/CaseGen"),
    .plugin(
      name: "CasePlugin", capability: .buildTool(), dependencies: ["CaseGen"],
      path: "clients/swift/Plugins/CasePlugin"),
    .testTarget(
      name: "CaseKitTests", dependencies: ["CaseKit"], path: "clients/swift/Tests/CaseKitTests",
      plugins: ["CasePlugin"]),
  ]
)
