package vn.edu.hcmus.smartguard.ui.account

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.data.local.SessionStore
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.glass

@Composable
fun AccountButton(onClick: () -> Unit) {
    val session by SessionStore.session.collectAsState()
    val signedIn = session?.takeIf { !it.isExpired() }
    val label = if (signedIn == null) "Đăng nhập" else "Tài khoản"
    val initials = signedIn?.user?.initials.orEmpty()
    Box(
        modifier = Modifier
            .size(48.dp)
            .glass(CircleShape)
            .clickable(role = Role.Button, onClick = onClick)
            .semantics { contentDescription = label },
        contentAlignment = Alignment.Center
    ) {
        if (initials.isNotEmpty()) {
            Text(
                initials,
                style = MaterialTheme.typography.labelMedium,
                color = Water.OnDark,
                maxLines = 1,
                modifier = Modifier.clearAndSetSemantics { }
            )
        } else {
            Icon(
                WaterIcons.User,
                contentDescription = null,
                tint = Water.OnDark,
                modifier = Modifier.size(20.dp)
            )
        }
    }
}
