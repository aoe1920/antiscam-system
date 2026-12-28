package vn.edu.hcmus.smartguard.ui.water

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupProperties
import vn.edu.hcmus.smartguard.ui.theme.TinyStyle
import vn.edu.hcmus.smartguard.ui.theme.Water

@Immutable
data class MoreItem(val label: String, val danger: Boolean = false, val enabled: Boolean = true, val onSelect: () -> Unit)

@Composable
fun MoreMenu(label: String, items: List<MoreItem>, modifier: Modifier = Modifier, note: String? = null) {
    var open by remember { mutableStateOf(false) }
    val drop = with(LocalDensity.current) { 46.dp.roundToPx() }
    val night = Water.Dark
    val ground = if (night) Color(0xFA241E33) else Color(0xF7FFFFFF)
    Box(modifier) {
        Box(
            modifier = Modifier
                .size(40.dp)
                .clip(CircleShape)
                .background(if (night) Water.Now.soft else Color(0xB3FFFFFF))
                .border(1.dp, if (night) Water.Now.softEdge else Color(0xF2FFFFFF), CircleShape)
                .clickable(role = Role.Button) { open = !open }
                .semantics { contentDescription = label },
            contentAlignment = Alignment.Center
        ) {
            Icon(WaterIcons.More, contentDescription = null, tint = Water.Ink, modifier = Modifier.size(18.dp))
        }
        if (open) {
            Popup(
                alignment = Alignment.TopEnd,
                offset = IntOffset(0, drop),
                onDismissRequest = { open = false },
                properties = PopupProperties(focusable = true)
            ) {
                Column(
                    modifier = Modifier
                        .padding(8.dp)
                        .shadow(12.dp, MenuShape)
                        .clip(MenuShape)
                        .background(ground)
                        .then(if (night) Modifier.border(1.dp, Water.Now.softEdge, MenuShape) else Modifier)
                        .width(220.dp)
                        .padding(6.dp)
                ) {
                    items.forEach { item ->
                        Text(
                            item.label,
                            style = MaterialTheme.typography.titleSmall,
                            color = if (item.danger) Water.Danger else Water.Ink,
                            modifier = Modifier
                                .fillMaxWidth()
                                .alpha(if (item.enabled) 1f else 0.6f)
                                .clip(ItemShape)
                                .clickable(enabled = item.enabled, role = Role.Button) {
                                    open = false
                                    item.onSelect()
                                }
                                .heightIn(min = 44.dp)
                                .wrapContentHeight(Alignment.CenterVertically)
                                .padding(horizontal = 14.dp)
                        )
                    }
                    if (note != null) {
                        HorizontalDivider(color = Water.Hairline, modifier = Modifier.padding(top = 4.dp))
                        Text(note, style = TinyStyle, color = Water.Ink2, modifier = Modifier.padding(start = 14.dp, end = 14.dp, top = 8.dp, bottom = 6.dp))
                    }
                }
            }
        }
    }
}

private val MenuShape = RoundedCornerShape(18.dp)
private val ItemShape = RoundedCornerShape(12.dp)
