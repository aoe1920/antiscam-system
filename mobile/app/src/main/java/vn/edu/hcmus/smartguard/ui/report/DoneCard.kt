package vn.edu.hcmus.smartguard.ui.report

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.CardHeading
import vn.edu.hcmus.smartguard.ui.water.FrostCard
import vn.edu.hcmus.smartguard.ui.water.WaterIcons

internal val CodeStyle = SpanStyle(fontFamily = FontFamily.Monospace, fontWeight = FontWeight.SemiBold)

@Composable
internal fun DoneCard(
    title: String,
    body: @Composable AnnotatedString.Builder.() -> Unit,
    showIcon: Boolean = false,
    actions: @Composable ColumnScope.() -> Unit
) {
    FrostCard(title = null) {
        Column(
            modifier = Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            if (showIcon) {
                Icon(WaterIcons.CheckCircle, contentDescription = null, tint = Water.Good, modifier = Modifier.size(40.dp))
            }
            CardHeading(title)
            Text(
                buildAnnotatedString { body() },
                style = MaterialTheme.typography.labelSmall,
                color = Water.Ink2,
                textAlign = TextAlign.Center
            )
            actions()
        }
    }
}
