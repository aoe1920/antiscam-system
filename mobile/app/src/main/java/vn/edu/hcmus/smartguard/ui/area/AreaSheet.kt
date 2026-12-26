package vn.edu.hcmus.smartguard.ui.area

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.data.device.CurrentLocation
import vn.edu.hcmus.smartguard.domain.AreaAlert
import vn.edu.hcmus.smartguard.ui.home.LevelDot
import vn.edu.hcmus.smartguard.ui.home.Note
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterButtonKind
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.WaterSheet

private const val SUBTITLE_CURRENT = "Quanh vị trí hiện tại của bạn"
private const val SUBTITLE_DEFAULT = "Quanh ĐH Khoa học Tự nhiên, Q.5 (mặc định)"
private val RowShape = RoundedCornerShape(14.dp)
private val RoomyHeight = 520.dp

@Composable
fun AreaSheet(controller: AreaController, onClose: () -> Unit) {
    var selectedAlert by remember { mutableStateOf<AreaAlert?>(null) }
    var focusSeq by remember { mutableIntStateOf(0) }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { granted ->
        if (granted.values.any { it }) {
            controller.locateMe()
        } else {
            controller.onLocationPermissionDenied()
        }
    }

    LaunchedEffect(controller) {
        controller.onSheetOpened()
    }

    val alerts = (controller.load as? AreaLoad.Ready)?.alerts.orEmpty()

    LaunchedEffect(alerts) {
        val current = selectedAlert ?: return@LaunchedEffect
        selectedAlert = alerts.firstOrNull { it.id == current.id && it.coords != null }
    }

    val selectAlert: (AreaAlert) -> Unit = { alert ->
        if (alert.coords != null) {
            selectedAlert = alert
            focusSeq += 1
        }
    }

    val requestLocation: () -> Unit = {
        if (controller.hasLocationPermission()) {
            controller.locateMe()
        } else {
            permissionLauncher.launch(CurrentLocation.PERMISSIONS)
        }
    }

    WaterSheet(
        title = "Bản đồ cảnh báo 3 km",
        subtitle = if (controller.usingCurrentLocation) SUBTITLE_CURRENT else SUBTITLE_DEFAULT,
        onClose = onClose,
        fullHeight = true
    ) {
        WaterButton(
            text = if (controller.locating) "Đang lấy vị trí…" else "Dùng vị trí của tôi",
            onClick = requestLocation,
            kind = WaterButtonKind.Soft,
            enabled = !controller.locating,
            leading = WaterIcons.Locate,
            modifier = Modifier.fillMaxWidth()
        )

        controller.locateError?.let { error ->
            Text(
                text = error,
                style = MaterialTheme.typography.labelSmall,
                color = Water.Danger,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }
            )
        }

        BoxWithConstraints(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
        ) {
            val listMaxHeight = maxHeight * 0.40f
            val roomy = maxHeight >= RoomyHeight
            val picked = selectedAlert
            Column(
                modifier = Modifier.fillMaxSize(),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                AreaMap(
                    center = controller.center,
                    alerts = alerts,
                    selectedAlert = selectedAlert,
                    focusSeq = focusSeq,
                    showInfo = roomy,
                    onSelectAlert = selectAlert,
                    onClearSelection = { selectedAlert = null },
                    modifier = Modifier.weight(1f)
                )

                if (picked != null && !roomy) {
                    AlertInfoStrip(picked, onDismiss = { selectedAlert = null })
                } else {
                    AlertListSection(
                        load = controller.load,
                        selectedId = picked?.id,
                        onSelectAlert = selectAlert,
                        onRetry = controller::refresh,
                        modifier = Modifier
                            .fillMaxWidth()
                            .heightIn(max = listMaxHeight)
                    )
                }
            }
        }
    }
}

@Composable
private fun AlertListSection(
    load: AreaLoad,
    selectedId: String?,
    onSelectAlert: (AreaAlert) -> Unit,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier
) {
    when (load) {
        AreaLoad.Loading -> {
            Column(modifier = modifier.padding(vertical = 4.dp)) {
                Note("Đang tải cảnh báo…")
            }
        }
        is AreaLoad.Failed -> {
            Column(
                modifier = modifier
                    .padding(vertical = 4.dp)
                    .semantics { liveRegion = LiveRegionMode.Polite },
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Note(load.message)
                WaterButton(
                    text = "Thử lại",
                    onClick = onRetry,
                    kind = WaterButtonKind.Soft,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }
        is AreaLoad.Ready -> {
            if (load.alerts.isEmpty()) {
                Column(modifier = modifier.padding(vertical = 4.dp)) {
                    Note("Chưa có cảnh báo nào trong khu vực này.")
                }
            } else {
                LazyColumn(modifier = modifier) {
                    itemsIndexed(
                        items = load.alerts,
                        key = { index, alert -> "${alert.id}#$index" }
                    ) { index, alert ->
                        if (index > 0) HorizontalDivider(color = Water.Hairline)
                        AlertListRow(
                            alert = alert,
                            selected = alert.id == selectedId,
                            onClick = if (alert.coords != null) {
                                { onSelectAlert(alert) }
                            } else {
                                null
                            }
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun AlertListRow(alert: AreaAlert, selected: Boolean, onClick: (() -> Unit)?) {
    val background = if (selected) Water.Link.copy(alpha = 0.10f) else Water.Sheet
    val clickModifier = if (onClick != null) {
        Modifier.clickable(role = Role.Button, onClick = onClick)
    } else {
        Modifier
    }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RowShape)
            .background(background)
            .then(clickModifier)
            .heightIn(min = 48.dp)
            .semantics(mergeDescendants = true) { }
            .padding(horizontal = 8.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        LevelDot(alert.tone)
        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(
                text = alert.title,
                style = MaterialTheme.typography.bodyMedium,
                color = Water.Ink
            )
            Text(
                text = alert.metaLine,
                style = MaterialTheme.typography.labelSmall,
                color = Water.Ink2
            )
        }
    }
}
