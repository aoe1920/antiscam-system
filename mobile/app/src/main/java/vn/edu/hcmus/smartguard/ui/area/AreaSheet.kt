package vn.edu.hcmus.smartguard.ui.area

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import vn.edu.hcmus.smartguard.data.device.CurrentLocation
import vn.edu.hcmus.smartguard.domain.AreaAlert
import vn.edu.hcmus.smartguard.ui.home.Note
import vn.edu.hcmus.smartguard.ui.home.bar
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.WaterButton
import vn.edu.hcmus.smartguard.ui.water.WaterButtonKind
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.WaterLink
import vn.edu.hcmus.smartguard.ui.water.WaterSheet

private const val SUBTITLE_CURRENT = "Quanh vị trí hiện tại của bạn (3 km)"
private const val SUBTITLE_NO_LOCATION = "Chưa có vị trí của bạn. Bật vị trí để lọc cảnh báo trong 3 km quanh bạn."
private val RowShape = RoundedCornerShape(10.dp)
private val MapHeight = 300.dp

@Composable
fun AreaSheet(controller: AreaController, onClose: () -> Unit) {
    var selectedAlert by remember { mutableStateOf<AreaAlert?>(null) }
    var focusSeq by remember { mutableIntStateOf(0) }

    var large by remember { mutableStateOf(false) }
    val tall = (LocalConfiguration.current.screenHeightDp * 0.62f).dp.coerceAtLeast(MapHeight)
    val mapHeight by animateDpAsState(if (large) tall else MapHeight, label = "mapHeight")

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

    LaunchedEffect(alerts, controller.pendingFocusAlertId) {
        val targetId = controller.pendingFocusAlertId
        if (targetId != null) {
            val match = alerts.firstOrNull { it.id == targetId && it.coords != null }
            if (match != null) {
                selectedAlert = match
                focusSeq += 1
                controller.clearFocusAlert()
                return@LaunchedEffect
            }
        }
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
        onClose = onClose,
        gap = 12.dp,
        lead = 6.dp,
        side = 17.dp,
        tall = 0.86f
    ) {
        Note(if (controller.usingCurrentLocation) SUBTITLE_CURRENT else SUBTITLE_NO_LOCATION)
        WaterButton(
            text = if (controller.locating) "Đang lấy vị trí…" else "Dùng vị trí của tôi",
            onClick = requestLocation,
            kind = WaterButtonKind.Soft,
            enabled = !controller.locating,
            minHeight = 44.dp,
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

        AreaMap(
            center = controller.center,
            alerts = alerts,
            selectedAlert = selectedAlert,
            focusSeq = focusSeq,
            large = large,
            onToggleLarge = { large = !large },
            onSelectAlert = selectAlert,
            onClearSelection = { selectedAlert = null },
            modifier = Modifier.height(mapHeight)
        )

        AlertListSection(
            load = controller.load,
            selectedId = selectedAlert?.id,
            onSelectAlert = selectAlert,
            onRetry = controller::refresh,
            modifier = Modifier.fillMaxWidth()
        )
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
                WaterLink("Thử lại", onClick = onRetry)
            }
        }
        is AreaLoad.Ready -> {
            if (load.alerts.isEmpty()) {
                Column(modifier = modifier.padding(vertical = 4.dp)) {
                    Note("Chưa có cảnh báo nào trong khu vực này.")
                }
            } else {
                Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    load.alerts.forEach { alert ->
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
    val background = if (selected) Water.Now.rowOn else Color.Transparent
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
            .heightIn(min = 40.dp)
            .semantics(mergeDescendants = true) { }
            .padding(horizontal = 6.dp, vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(Modifier.size(8.dp).clip(CircleShape).background(alert.tone.bar()))
        Text(
            text = alert.title,
            style = MaterialTheme.typography.bodyMedium,
            color = Water.Ink,
            modifier = Modifier.weight(1f).semantics { stateDescription = alert.metaLine }
        )
        alert.distanceText.takeIf { it.isNotEmpty() }?.let {
            Text(text = it, style = MaterialTheme.typography.labelSmall, color = Water.Ink2)
        }
    }
}
