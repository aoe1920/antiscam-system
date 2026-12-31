package vn.edu.hcmus.smartguard.ui.water

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.ui.theme.TinyStyle
import vn.edu.hcmus.smartguard.ui.theme.Water

private val OptionShape = RoundedCornerShape(20.dp)

@Composable
fun WaterOptionRow(
    label: String,
    detail: String,
    selected: Boolean,
    onSelect: () -> Unit,
    enabled: Boolean = true,
    detailStyle: TextStyle = TinyStyle
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(OptionShape)
            .background(if (selected) Water.Now.rowOn else Water.Now.row)
            .border(
                width = if (selected) 1.5.dp else 1.dp,
                color = if (selected) Water.Now.rowOnEdge else Water.Now.rowEdge,
                shape = OptionShape
            )
            .selectable(
                selected = selected,
                enabled = enabled,
                role = Role.RadioButton,
                onClick = onSelect
            )
            .padding(horizontal = 15.dp, vertical = 13.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        RadioMark(selected)
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(label, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = Water.Ink)
            Text(detail, style = detailStyle, color = Water.Ink2)
        }
    }
}

@Composable
private fun RadioMark(selected: Boolean) {
    val edge = if (selected) Water.Link else Water.Ink2
    Box(
        modifier = Modifier
            .padding(top = 4.dp)
            .size(13.dp)
            .background(if (Water.Ink.luminance() > 0.5f) Color.Transparent else Color.White, CircleShape)
            .border(1.dp, edge, CircleShape),
        contentAlignment = Alignment.Center
    ) {
        if (selected) Box(Modifier.size(7.dp).background(edge, CircleShape))
    }
}
