package com.motuskit.casekit

import android.widget.FrameLayout
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.currentCompositionLocalContext
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView

/**
 * The screen case shoots. Give it the whole screen, in debug builds, inside the theme your
 * components need. case-ksp adds `CaseHost()`, which fills the registry in.
 */
@Composable
fun CaseHost(registry: CaseRegistry, background: Color = Color.White) {
  val context = LocalContext.current
  val stage = remember { Stage(FrameLayout(context)) }
  val model = remember { CaseModel(registry, stage) }
  stage.locals = currentCompositionLocalContext
  AndroidView(factory = { stage.view }, modifier = Modifier.fillMaxSize().background(background))
  LaunchedEffect(model) { model.run() }
}
