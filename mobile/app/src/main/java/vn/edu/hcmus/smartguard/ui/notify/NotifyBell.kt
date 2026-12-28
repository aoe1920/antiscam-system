package vn.edu.hcmus.smartguard.ui.notify

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.domain.FamilyAlert
import vn.edu.hcmus.smartguard.ui.theme.TabLabelStyle
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.glass

@Composable
fun NotifyBell(unread: Int, onClick: () -> Unit) {
    val badge = FamilyAlert.badge(unread)
    Box(
        modifier = Modifier
            .size(44.dp)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics(mergeDescendants = true) {
                contentDescription = if (unread > 0) "Thông báo, $unread cảnh báo mới từ người thân" else "Thông báo"
            },
        contentAlignment = Alignment.Center
    ) {
        Box(modifier = Modifier.size(44.dp).glass(CircleShape), contentAlignment = Alignment.Center) {
            Icon(WaterIcons.Bell, contentDescription = null, tint = Water.OnDark, modifier = Modifier.size(20.dp))
        }
        if (badge != null) {
            Text(
                badge,
                style = TabLabelStyle,
                fontWeight = FontWeight.SemiBold,
                color = Color.White,
                textAlign = TextAlign.Center,
                maxLines = 1,
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(top = 4.dp, end = 4.dp)
                    .clip(CircleShape)
                    .background(Color(0xD9FFFFFF))
                    .padding(2.dp)
                    .clip(CircleShape)
                    .background(Water.Badge)
                    .defaultMinSize(minWidth = 18.dp, minHeight = 18.dp)
                    .padding(horizontal = 5.dp, vertical = 2.dp)
                    .clearAndSetSemantics { }
            )
        }
    }
}
