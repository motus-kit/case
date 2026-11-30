package com.example.app

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** Who someone is, in one row. */
@Composable
fun Profile(name: String, role: String? = null, tags: List<String> = emptyList()) {
  Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
    Box(Modifier.size(48.dp).background(Color(0x265856D6), CircleShape), Alignment.Center) {
      BasicText(name.take(1), style = TextStyle(fontSize = 22.sp, fontWeight = FontWeight.Bold))
    }
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
      BasicText(name, style = TextStyle(fontSize = 17.sp, fontWeight = FontWeight.SemiBold))
      if (role != null) BasicText(role, style = TextStyle(Color.Gray, fontSize = 15.sp))
      if (tags.isNotEmpty())
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          for (tag in tags)
            BasicText(
              tag,
              Modifier.background(Color(0x26888888), CircleShape).padding(horizontal = 8.dp, vertical = 2.dp),
              TextStyle(fontSize = 12.sp),
            )
        }
    }
  }
}
