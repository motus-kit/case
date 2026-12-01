import XCTest

@testable import CaseKit

final class TreeTests: XCTestCase {
  func testLinesAsEveryClientWritesThem() {
    let at = { (x: CGFloat) in CGRect(x: 100 + x, y: 50 + x, width: 40.4, height: 19.6) }
    let nodes = [
      TreeNode(
        role: "button", name: "Save", flags: ["disabled"], frame: at(4),
        children: [TreeNode(role: "text", name: "Save \"all\"", frame: at(8))]),
      TreeNode(role: "textbox", name: "Name", flags: ["value \(quote("Ed"))"], frame: at(0)),
    ]
    XCTAssertEqual(
      treeText(nodes, from: CGPoint(x: 100, y: 50)),
      """
      button "Save" disabled 4,4 40x20
        text "Save \\"all\\"" 8,8 40x20
      textbox "Name" value "Ed" 0,0 40x20
      """)
  }
}
