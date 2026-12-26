package vn.edu.hcmus.smartguard.ui.water

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.ui.theme.Water

private val SheetShape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp)
private val Scrim = Color(0x99091024)
private val FieldBorder = Color(0x801D2536)

@Composable
fun WaterSheet(
    title: String,
    onClose: () -> Unit,
    subtitle: String? = null,
    fullHeight: Boolean = false,
    content: @Composable ColumnScope.() -> Unit
) {
    BackHandler(onBack = onClose)
    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val tallest = maxHeight * 0.94f
        Box(
            Modifier
                .matchParentSize()
                .background(Scrim)
                .pointerInput(onClose) { detectTapGestures { onClose() } }
        )
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .statusBarsPadding()
                .then(if (fullHeight) Modifier.height(tallest) else Modifier.heightIn(max = tallest))
                .clip(SheetShape)
                .background(Water.Sheet)
                .pointerInput(Unit) { detectTapGestures { } }
                .semantics { paneTitle = title }
                .windowInsetsPadding(WindowInsets.navigationBars.union(WindowInsets.ime))
                .padding(start = 18.dp, end = 18.dp, top = 10.dp, bottom = 14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        title,
                        style = MaterialTheme.typography.titleMedium,
                        color = Water.Ink,
                        modifier = Modifier.semantics { heading() }
                    )
                    if (subtitle != null) Text(subtitle, style = MaterialTheme.typography.labelSmall, color = Water.Ink2)
                }
                IconButton(onClick = onClose) {
                    Icon(WaterIcons.Close, contentDescription = "Đóng", tint = Water.Ink, modifier = Modifier.size(20.dp))
                }
            }
            CompositionLocalProvider(LocalFieldBorder provides FieldBorder) {
                if (fullHeight) {
                    content()
                } else {
                    Column(
                        modifier = Modifier.verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(16.dp),
                        content = content
                    )
                }
            }
        }
    }
}
