package com.motuskit.casekit

import android.os.Build
import android.view.View
import android.widget.FrameLayout
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalContext
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Recomposer
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Modifier
import androidx.compose.ui.MotionDurationScale
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionOnScreen
import androidx.compose.ui.platform.AndroidUiDispatcher
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** Pixels on the screen. */
internal data class Placed(val x: Float, val y: Float, val width: Int, val height: Int)

/**
 * Where docs are composed. Each has its own recomposer, so that one that throws takes nothing else
 * with it, and no animation runs.
 */
internal class Stage(val view: FrameLayout) {
  var locals: CompositionLocalContext? = null
  private var current: Run? = null

  init {
    view.keepScreenOn = true
  }

  val density: Float
    get() = view.resources.displayMetrics.density

  /** What is under another app, or on a screen that is off, can't be shot. */
  val inFront: Boolean
    get() = view.isAttachedToWindow && view.windowVisibility == View.VISIBLE

  /** Shows the doc, and waits until it keeps its place for two frames. */
  suspend fun show(width: Double?, content: @Composable () -> Unit): Placed? =
    withContext(AndroidUiDispatcher.Main) {
      clear()
      val run = Run(width, content)
      current = run
      run.settle()
    }

  /** What the doc shows, as text; null when it can't say. */
  suspend fun tree(at: Placed): String? =
    withContext(AndroidUiDispatcher.Main) { runCatching { semanticsTree(view, at, density) }.getOrNull() }

  /** Older ones can't say when a frame is on the screen. */
  val snapshots: Boolean
    get() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q

  suspend fun snapshot(q: CaseRPC.Snapshot): ByteArray =
    withContext(AndroidUiDispatcher.Main) { view.snapshot(q) }

  fun clear() {
    current?.end()
    current = null
  }

  private inner class Run(width: Double?, content: @Composable () -> Unit) {
    private val scope = CoroutineScope(AndroidUiDispatcher.Main + Still + SupervisorJob())
    private val recomposer = Recomposer(scope.coroutineContext)
    private val compose = ComposeView(view.context)
    private var placed: Placed? = null
    private var error: Throwable? = null
    /** False while the view is added: a throw then would leave Android's views half attached. */
    private var shown by mutableStateOf(false)

    init {
      scope.launch(start = CoroutineStart.UNDISPATCHED) {
        try {
          recomposer.runRecomposeAndApplyChanges()
        } catch (e: Exception) {
          error = e
        }
      }
      compose.setParentCompositionContext(recomposer)
      compose.setContent { if (shown) Frame(width, content) }
      view.addView(compose)
      shown = true
    }

    @Composable
    private fun Frame(width: Double?, content: @Composable () -> Unit) {
      val own = LocalView.current
      val focus = LocalFocusManager.current
      val side = if (width == null) 16.dp else 0.dp
      // Below the status bar.
      Box(Modifier.fillMaxSize().padding(start = side, end = side, top = 72.dp)) {
        Box((if (width == null) Modifier else Modifier.width(width.dp)).onGloballyPositioned {
          val at = it.positionOnScreen()
          placed = Placed(at.x, at.y, it.size.width, it.size.height)
        }) {
          val locals = locals
          if (locals == null) content()
          else
            CompositionLocalProvider(locals) {
              CompositionLocalProvider(
                LocalView provides own,
                LocalFocusManager provides focus,
                content = content,
              )
            }
        }
      }
    }

    /** Something that never stops moving is shot anyway. */
    suspend fun settle(): Placed? {
      var last: Placed? = null
      var still = 0
      var frames = 0
      while (still < 2 && frames++ < 60) {
        withFrameNanos {}
        error?.let { throw it }
        still = if (placed != null && placed == last && !recomposer.hasPendingWork) still + 1 else 0
        last = placed
      }
      return placed
    }

    fun end() {
      // A composition that threw may throw again.
      runCatching { compose.disposeComposition() }
      runCatching { view.removeView(compose) }
      recomposer.cancel()
      scope.cancel()
    }
  }

  private object Still : MotionDurationScale {
    override val scaleFactor = 0f
  }
}
