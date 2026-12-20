package com.motuskit.casekit

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.graphics.Bitmap
import android.graphics.Rect
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.PixelCopy
import android.view.View
import android.view.Window
import androidx.annotation.RequiresApi
import java.io.ByteArrayOutputStream
import kotlin.coroutines.resume
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext

/** What the app's window shows in the rect: no status bar, no keyboard, no dialogs. */
@RequiresApi(Build.VERSION_CODES.Q)
internal suspend fun View.snapshot(q: CaseRPC.Snapshot): ByteArray {
  val window = context.activity()?.window ?: fail("the host is in no activity")
  val from = rect(q.rect, window.decorView)
  if (from.isEmpty) fail("rendered off the screen")
  // A frame that is drawn may not be on the screen yet.
  suspendCancellableCoroutine { c ->
    viewTreeObserver.registerFrameCommitCallback { if (c.isActive) c.resume(Unit) }
    invalidate()
  }
  // maxEdge caps the width, so a tall picture stays sharp; 16384 px caps the height.
  val scale = minOf(1f, q.maxEdge.toFloat() / from.width(), 16384f / from.height())
  val size = { n: Int -> max(1, (n * scale).toInt()) }
  val to = Bitmap.createBitmap(size(from.width()), size(from.height()), Bitmap.Config.ARGB_8888)
  val status = suspendCancellableCoroutine { c ->
    PixelCopy.request(window, from, to, { c.resume(it) }, Handler(Looper.getMainLooper()))
  }
  if (status != PixelCopy.SUCCESS) fail("PixelCopy gave $status")
  return withContext(Dispatchers.Default) {
    to.setHasAlpha(false)
    val png = ByteArrayOutputStream()
    to.compress(Bitmap.CompressFormat.PNG, 100, png)
    to.recycle()
    png.toByteArray()
  }
}

private fun View.rect(r: CaseRPC.Rect, decor: View): Rect {
  val at = IntArray(2).also(decor::getLocationOnScreen)
  val d = resources.displayMetrics.density.toDouble()
  return Rect(
    max(0, floor(r.x * d).toInt() - at[0]),
    max(0, floor(r.y * d).toInt() - at[1]),
    min(decor.width, ceil((r.x + r.width) * d).toInt() - at[0]),
    min(decor.height, ceil((r.y + r.height) * d).toInt() - at[1]),
  )
}

private fun fail(message: String): Nothing = throw RpcError(RpcError.CAPTURE, message)

private tailrec fun Context.activity(): Activity? =
  this as? Activity ?: (this as? ContextWrapper)?.baseContext?.activity()
