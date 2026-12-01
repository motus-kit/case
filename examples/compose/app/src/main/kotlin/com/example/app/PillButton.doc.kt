package com.example.app

import androidx.compose.runtime.Composable
import com.motuskit.casekit.CaseDoc
import com.motuskit.casekit.caseAction

@CaseDoc
object PillButtonDoc {
  data class Props(
    /** What tapping does, as a verb. */
    val title: String = "Save",
    /** Off while the action can't run. */
    val enabled: Boolean = true,
    /** `secondary` beside a main button, `danger` for what can't be undone. */
    val style: PillButtonStyle = PillButtonStyle.Primary,
  )

  val variants =
    mapOf(
      "danger" to Props(title = "Delete", style = PillButtonStyle.Danger),
      "disabled" to Props(enabled = false),
      "secondary" to Props(title = "Cancel", style = PillButtonStyle.Secondary),
    )

  @Composable
  fun Render(p: Props) {
    PillButton(p.title, p.style, p.enabled) { caseAction("tap", p.title) }
  }
}
