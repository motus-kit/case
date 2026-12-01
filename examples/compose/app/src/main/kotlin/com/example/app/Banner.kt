package com.example.app

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

enum class BannerTone(val color: Color, val mark: String) {
  Info(Color(0xFF0A84FF), "i"),
  Success(Color(0xFF1B7F3B), "✓"),
  Warning(Color(0xFFC77700), "!"),
  Error(Color(0xFFD92D20), "×"),
}

/** A message about the whole screen, at its top. Says what happened and what to do. */
@Composable
fun Banner(
  title: String,
  message: String? = null,
  tone: BannerTone = BannerTone.Info,
  onDismiss: (() -> Unit)? = null,
) {
  Row(
    Modifier.width(340.dp).background(tone.color.copy(alpha = 0.12f), RoundedCornerShape(12.dp)).padding(14.dp),
    horizontalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    BasicText(tone.mark, style = TextStyle(tone.color, fontSize = 17.sp, fontWeight = FontWeight.Bold))
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
      BasicText(title, style = TextStyle(fontSize = 17.sp, fontWeight = FontWeight.SemiBold))
      if (message != null) BasicText(message, style = TextStyle(Color.Gray, fontSize = 15.sp))
    }
    if (onDismiss != null)
      BasicText("×", Modifier.clickable(onClick = onDismiss), TextStyle(Color.Gray, fontSize = 17.sp))
  }
}
