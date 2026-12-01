package com.example.app

import androidx.compose.runtime.Composable
import com.motuskit.casekit.CaseDoc
import com.motuskit.casekit.caseAction

@CaseDoc
object BannerDoc {
  data class Props(
    /** What happened, in a few words. */
    val title: String = "Sync paused",
    /** What to do about it. */
    val message: String? = "Connect to Wi-Fi to upload 12 photos.",
    /** `error` for what failed, `warning` for what will fail soon. */
    val tone: BannerTone = BannerTone.Info,
    /** Shows a close button. */
    val dismissible: Boolean = true,
  )

  val variants =
    mapOf(
      "success" to Props(title = "Backed up", message = null, tone = BannerTone.Success, dismissible = false),
      "warning" to
        Props(title = "Storage almost full", message = "Free up space or photos stop syncing.", tone = BannerTone.Warning),
      "error" to Props(title = "Upload failed", message = "Check your connection and try again.", tone = BannerTone.Error),
      "long" to
        Props(
          message =
            "Photos and videos wait on this phone until you connect to Wi-Fi. Turn on mobile data in Settings to upload now."
        ),
    )

  @Composable
  fun Render(p: Props) {
    Banner(p.title, p.message, p.tone, if (p.dismissible) ({ caseAction("dismiss") }) else null)
  }
}
