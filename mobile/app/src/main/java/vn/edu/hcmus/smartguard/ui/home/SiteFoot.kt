package vn.edu.hcmus.smartguard.ui.home

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.ui.theme.TinyStyle
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.foot

private const val PRIVACY_PAGE = "https://antiscam-system.vercel.app/privacy"
private const val SOURCE_PAGE = "https://github.com/aoe1920/antiscam-system"

@Composable
fun SiteFoot(modifier: Modifier = Modifier) {
    val browser = LocalUriHandler.current
    Box(modifier = modifier) {
        Column(
            modifier = Modifier.foot(RoundedCornerShape(30.dp)).fillMaxWidth().padding(horizontal = 14.dp, vertical = 6.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Line {
                Text("© 2026 SmartGuard. All rights reserved.", style = TinyStyle, color = Color.White)
                Dot()
            }
            Line {
                Text(
                    "Chính sách bảo mật",
                    style = TinyStyle,
                    fontWeight = FontWeight.Medium,
                    color = Color.White,
                    modifier = Modifier.clickable(role = Role.Button) { runCatching { browser.openUri(PRIVACY_PAGE) } }
                )
                Dot()
                Row(
                    modifier = Modifier.clickable(role = Role.Button) { runCatching { browser.openUri(SOURCE_PAGE) } },
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(WaterIcons.Github, contentDescription = null, tint = Color.White, modifier = Modifier.size(14.dp))
                    Text("GitHub", style = TinyStyle, fontWeight = FontWeight.Medium, color = Color.White)
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Line(content: @Composable () -> Unit) {
    FlowRow(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally)
    ) { content() }
}

@Composable
private fun Dot() = Text("·", style = TinyStyle, color = Color.White, modifier = Modifier.clearAndSetSemantics { })
