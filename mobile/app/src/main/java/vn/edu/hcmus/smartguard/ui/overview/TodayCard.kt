package vn.edu.hcmus.smartguard.ui.overview

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.domain.DayStats
import vn.edu.hcmus.smartguard.domain.DayStatsRow
import vn.edu.hcmus.smartguard.ui.home.LevelDot
import vn.edu.hcmus.smartguard.ui.home.orb
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.WaterSheet
import vn.edu.hcmus.smartguard.ui.water.frost

private val TodayCardShape = RoundedCornerShape(28.dp)

@Composable
fun TodayCard(
    stats: DayStats,
    onOpen: () -> Unit,
    modifier: Modifier = Modifier
) {
    val numberStyle = MaterialTheme.typography.titleMedium.copy(fontFeatureSettings = "tnum")
    val summaryDescription =
        "Hôm nay trên máy này: Đã kiểm tra ${stats.total}, Nguy hiểm ${stats.dangerous}, Thận trọng ${stats.caution}."

    Column(
        modifier = modifier
            .fillMaxWidth()
            .frost(TodayCardShape)
            .clickable(role = Role.Button, onClickLabel = "Xem chi tiết", onClick = onOpen)
            .heightIn(min = 48.dp)
            .semantics(mergeDescendants = true) { contentDescription = summaryDescription }
            .padding(horizontal = 18.dp, vertical = 14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                "Hôm nay trên máy này",
                style = MaterialTheme.typography.titleSmall,
                color = Water.Ink,
                modifier = Modifier
                    .weight(1f)
                    .semantics { heading() }
            )
            Icon(
                WaterIcons.Forward,
                contentDescription = null,
                tint = Water.Ink2,
                modifier = Modifier.size(18.dp)
            )
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.Top
        ) {
            MetricColumn(
                value = stats.total,
                label = "Đã kiểm tra",
                valueColor = Water.Ink,
                numberStyle = numberStyle,
                modifier = Modifier.weight(1f)
            )
            MetricColumn(
                value = stats.dangerous,
                label = "Nguy hiểm",
                valueColor = if (stats.dangerous > 0) Water.Danger else Water.Ink,
                numberStyle = numberStyle,
                modifier = Modifier.weight(1f)
            )
            MetricColumn(
                value = stats.caution,
                label = "Thận trọng",
                valueColor = Water.Ink,
                numberStyle = numberStyle,
                modifier = Modifier.weight(1f)
            )
        }
    }
}

@Composable
private fun MetricColumn(
    value: Int,
    label: String,
    valueColor: Color,
    numberStyle: TextStyle,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier,
        verticalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        Text(value.toString(), style = numberStyle, color = valueColor)
        Text(label, style = MaterialTheme.typography.labelSmall, color = Water.Ink2)
    }
}

@Composable
fun TodaySheet(stats: DayStats, onClose: () -> Unit) {
    val subtitle = if (stats.isEmpty) null else "Tổng cộng ${stats.total} lượt trên máy này"
    WaterSheet(
        title = "Kiểm tra hôm nay",
        subtitle = subtitle,
        onClose = onClose
    ) {
        if (stats.isEmpty) {
            Text(
                "Hôm nay chưa có lượt kiểm tra nào.",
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
                        .background(row.tone.orb().mid)
                )
            }
        }
    }
}
