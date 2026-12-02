package com.motuskit.casekit

import android.view.View
import android.view.ViewGroup
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.state.ToggleableState

/**
 * One thing a person reads or uses. Every client writes these as the same lines: `role "name"
 * [flags] x,y wxh`, indented by nesting, so an agent reads and diffs them as text. Boxes are dp
 * from the render rect's corner.
 */
internal data class TreeNode(
  val role: String,
  val name: String?,
  val flags: List<String>,
  val box: List<Double>,
  val children: List<TreeNode> = emptyList(),
)

/** What JSON.stringify gives for a string, as the web writes it. */
internal fun quote(s: String): String = buildString {
  append('"')
  for (c in s)
    when (c) {
      '"' -> append("\\\"")
      '\\' -> append("\\\\")
      '\n' -> append("\\n")
      '\t' -> append("\\t")
      else -> append(c)
    }
  append('"')
}

internal fun treeText(nodes: List<TreeNode>): String {
  val out = mutableListOf<String>()
  fun walk(n: TreeNode, depth: Int) {
    // Half up, as the web rounds.
    val (x, y, w, h) = n.box.map { Math.round(it) }
    val parts = listOfNotNull(n.role, n.name?.let(::quote)) + n.flags + "$x,$y ${w}x$h"
    out += "  ".repeat(depth) + parts.joinToString(" ")
    n.children.forEach { walk(it, depth + 1) }
  }
  nodes.forEach { walk(it, 0) }
  return out.joinToString("\n")
}

private val ROLES =
  mapOf(
    Role.Button to "button",
    Role.Checkbox to "checkbox",
    Role.Switch to "switch",
    Role.RadioButton to "radio",
    Role.Tab to "tab",
    Role.Image to "image",
    Role.DropdownList to "combobox",
  )

/** As JavaScript writes a number: no ".0" on a whole one. */
internal fun number(f: Float): String = if (f == Math.round(f).toFloat()) "${Math.round(f)}" else "$f"

private fun words(s: String?) = s?.split(Regex("\\s+"))?.filter { it.isNotEmpty() }?.joinToString(" ")

/** The doc's merged semantics, as lines; null when the stage holds no composition. */
internal fun semanticsTree(stage: View, origin: Placed, density: Float): String? {
  val root = find(stage) ?: return null
  // Semantics are in window pixels; the render rect is on the screen.
  val screen = IntArray(2).also { root.view.getLocationOnScreen(it) }
  val window = IntArray(2).also { root.view.getLocationInWindow(it) }
  val dx = screen[0] - window[0] - origin.x
  val dy = screen[1] - window[1] - origin.y
  fun line(n: SemanticsNode): TreeNode? {
    val c = n.config
    val label = words(c.getOrNull(SemanticsProperties.ContentDescription)?.joinToString(" "))
    val text = words(c.getOrNull(SemanticsProperties.Text)?.joinToString(" ") { it.text })
    val edit = c.getOrNull(SemanticsProperties.EditableText)?.text
    val toggle = c.getOrNull(SemanticsProperties.ToggleableState)
    val known = c.getOrNull(SemanticsProperties.Role)?.let { ROLES[it] }
    val range = c.getOrNull(SemanticsProperties.ProgressBarRangeInfo)
    val slider = range != null && SemanticsActions.SetProgress in c
    val role =
      when {
        edit != null -> "textbox"
        known != null -> known
        slider -> "slider"
        SemanticsProperties.Heading in c -> "heading"
        SemanticsActions.OnClick in c -> "button"
        label != null || text != null -> "text"
        else -> null
      } ?: return null
    val flags = buildList {
      if (SemanticsProperties.Disabled in c) add("disabled")
      if (toggle == ToggleableState.On) add("checked")
      if (c.getOrNull(SemanticsProperties.Selected) == true) add("selected")
      // Collapse is offered by what is open.
      if (SemanticsActions.Collapse in c) add("expanded")
      if (!edit.isNullOrEmpty()) add("value ${quote(edit)}")
      else if (slider && range != null)
        add("value ${quote(c.getOrNull(SemanticsProperties.StateDescription) ?: number(range.current))}")
    }
    val b = n.boundsInWindow
    val box = listOf(b.left + dx, b.top + dy, b.width, b.height).map { it.toDouble() / density }
    return TreeNode(role, label ?: text, flags, box)
  }
  fun nodes(n: SemanticsNode): List<TreeNode> {
    val kids = n.children.flatMap(::nodes)
    val own = line(n) ?: return kids
    return listOf(own.copy(children = kids))
  }
  return treeText(nodes(root.semanticsOwner.rootSemanticsNode))
}

private fun find(v: View): ViewRootForTest? {
  if (v is ViewRootForTest) return v
  if (v !is ViewGroup) return null
  for (i in 0 until v.childCount) find(v.getChildAt(i))?.let {
    return it
  }
  return null
}
