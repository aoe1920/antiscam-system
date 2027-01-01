package vn.edu.hcmus.smartguard.ui.family

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

@Composable
fun QrMatrixView(rows: List<String>, modifier: Modifier = Modifier) {
    val size = rows.size
    if (size == 0) return
    val quiet = 4
    Canvas(
        modifier = modifier
            .size(220.dp)
            .clip(RoundedCornerShape(16.dp))
            .background(Color.White)
            .padding(6.dp)
            .semantics { contentDescription = "Mã QR mời gia đình" }
    ) {
        val total = size + quiet * 2
        val cell = minOf(this.size.width, this.size.height) / total
        rows.forEachIndexed { r, line ->
            line.forEachIndexed { c, ch ->
                if (ch == '1') {
                    drawRect(
                        color = Color.Black,
                        topLeft = Offset((c + quiet) * cell, (r + quiet) * cell),
                        size = Size(cell + 0.5f, cell + 0.5f)
                    )
                }
            }
        }
    }
}
