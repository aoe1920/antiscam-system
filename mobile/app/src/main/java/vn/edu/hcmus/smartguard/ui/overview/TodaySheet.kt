package vn.edu.hcmus.smartguard.ui.overview

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.domain.DayLabel
import vn.edu.hcmus.smartguard.domain.DayStats
import vn.edu.hcmus.smartguard.domain.DayStatsRow
import vn.edu.hcmus.smartguard.ui.home.LevelDot
import vn.edu.hcmus.smartguard.ui.home.bar
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.WaterSheet

@Composable
fun TodaySheet(stats: DayStats, onClose: () -> Unit) {
    WaterSheet(
        title = "Kiểm chứng hôm nay",
        subtitle = "${DayLabel.of(stats.dayKey)} · trên máy này",
        onClose = onClose
    ) {
        if (stats.isEmpty) {
            Text(
                "Hôm nay chưa có lượt kiểm chứng nào.",
                style = MaterialTheme.typography.bodyMedium,
                color = Water.Ink2
            )
        } else {
            val numberStyle = MaterialTheme.typography.titleSmall.copy(fontFeatureSettings = "tnum")
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                for (row in stats.rows()) {
                    LevelStatRow(row = row, numberStyle = numberStyle)
                }
            }
        }
    }
}

@Composable
private fun LevelStatRow(
    row: DayStatsRow,
    numberStyle: TextStyle
) {
    val rowDescription = "${row.label}: ${row.count} lượt, ${row.percent}%"
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .semantics(mergeDescendants = true) { contentDescription = rowDescription },
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                modifier = Modifier.weight(1f),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                LevelDot(row.tone)
                Text(
                    row.label,
                    style = MaterialTheme.typography.bodyMedium,
                    color = Water.Ink
                )
            }
            Text(
                "${row.count} · ${row.percent}%",
                style = numberStyle,
                color = Water.Ink
            )
        }
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(8.dp)
                .clip(CircleShape)
                .background(Water.Hairline)
        ) {
            if (row.percent > 0) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(row.percent / 100f)
                        .fillMaxHeight()
                        .clip(CircleShape)
                        .background(row.tone.bar())
                )
            }
        }
    }
}
