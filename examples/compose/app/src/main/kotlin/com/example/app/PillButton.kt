package com.example.app

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** The main action of a screen. */
@Composable
fun PillButton(
  title: String,
  style: PillButtonStyle = PillButtonStyle.Primary,
  enabled: Boolean = true,
  onClick: () -> Unit,
) {
  val (fill, ink) =
    when (style) {
      PillButtonStyle.Primary -> Color(0xFF5856D6) to Color.White
      PillButtonStyle.Secondary -> Color(0x33888888) to Color.Black
      PillButtonStyle.Danger -> Color(0xFFD92D20) to Color.White
    }
  BasicText(
    title,
    Modifier.alpha(if (enabled) 1f else 0.4f)
      .clip(CircleShape)
      .background(fill)
      .clickable(enabled, onClick = onClick)
      .padding(horizontal = 20.dp, vertical = 12.dp),
    TextStyle(color = ink, fontSize = 17.sp, fontWeight = FontWeight.SemiBold),
  )
}

enum class PillButtonStyle { Primary, Secondary, Danger }
