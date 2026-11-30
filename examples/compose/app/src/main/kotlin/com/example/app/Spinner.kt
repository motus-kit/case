package com.example.app

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Something is on its way. `speed` is seconds a turn. */
@Composable
fun Spinner(label: String, size: Float = 24f, speed: Float = 0.8f) {
  val turn by
    rememberInfiniteTransition(label = "spinner")
      .animateFloat(
        0f,
        360f,
        infiniteRepeatable(tween((speed * 1000).toInt(), easing = LinearEasing), RepeatMode.Restart),
        label = "turn",
      )
  Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
    Canvas(Modifier.size(size.dp).rotate(turn)) {
      val width = maxOf(2.dp.toPx(), this.size.minDimension / 10)
      drawArc(Color(0xFF18181B), 0f, 270f, false, style = Stroke(width, cap = StrokeCap.Round))
    }
    BasicText(label, style = TextStyle(color = Color(0xFF66676F), fontSize = 15.sp))
  }
}
