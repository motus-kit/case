package com.example.app

import androidx.compose.runtime.Composable
import com.motuskit.casekit.CaseDoc

@CaseDoc
object SpinnerDoc {
  data class Props(
    /** What is being waited for. */
    val label: String = "Loading",
    /** Width of the ring, in dp. */
    val size: Float = 24f,
    /** Seconds a turn. */
    val speed: Float = 0.8f,
  )

  val variants =
    mapOf(
      "large" to Props(label = "Syncing photos", size = 48f),
      "slow" to Props(label = "Waiting", speed = 2.4f),
    )

  @Composable
  fun Render(p: Props) {
    Spinner(p.label, p.size, p.speed)
  }
}
