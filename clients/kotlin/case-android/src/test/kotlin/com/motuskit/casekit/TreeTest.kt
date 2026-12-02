package com.motuskit.casekit

import org.junit.Assert.assertEquals
import org.junit.Test

class TreeTest {
  private fun at(x: Double) = listOf(x, x, 40.4, 19.6)

  @Test
  fun linesAsEveryClientWritesThem() {
    val nodes =
      listOf(
        TreeNode(
          "button",
          "Save",
          listOf("disabled"),
          at(4.0),
          listOf(TreeNode("text", "Save \"all\"", emptyList(), at(8.0))),
        ),
        TreeNode("textbox", "Name", listOf("value ${quote("Ed")}"), at(0.0)),
      )
    assertEquals(
      listOf(
        "button \"Save\" disabled 4,4 40x20",
        "  text \"Save \\\"all\\\"\" 8,8 40x20",
        "textbox \"Name\" value \"Ed\" 0,0 40x20",
      ),
      treeText(nodes).split("\n"),
    )
  }

  @Test
  fun numbersAsJavaScriptWritesThem() {
    assertEquals(listOf("40", "0.5"), listOf(number(40f), number(0.5f)))
  }
}
