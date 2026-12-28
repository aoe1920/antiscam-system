package vn.edu.hcmus.smartguard.ui.area

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color as AndroidColor
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import android.graphics.drawable.BitmapDrawable
import android.net.Uri
import android.view.MotionEvent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import java.io.File
import kotlin.math.max
import kotlin.math.roundToInt
import org.osmdroid.config.Configuration
import org.osmdroid.tileprovider.tilesource.OnlineTileSourceBase
import org.osmdroid.util.BoundingBox
import org.osmdroid.util.GeoPoint
import org.osmdroid.util.MapTileIndex
import org.osmdroid.views.CustomZoomButtonsController
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.Marker
import org.osmdroid.views.overlay.Polygon
import vn.edu.hcmus.smartguard.domain.AreaAlert
import vn.edu.hcmus.smartguard.domain.LatLng
import vn.edu.hcmus.smartguard.ui.home.bar
import vn.edu.hcmus.smartguard.ui.theme.OrbCaptionStyle
import vn.edu.hcmus.smartguard.ui.theme.TinyStyle
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.WaterIcons

private const val MODE_STREET = 0
private const val MODE_SATELLITE = 1
private const val ATTRIBUTION_STREET = "© OpenStreetMap"
private const val ATTRIBUTION_SATELLITE = "Tiles © Esri, Source: Esri, Maxar, Earthstar Geographics"
private const val USER_BLUE = 0xFF1A73E8.toInt()
private const val USER_CIRCLE_FILL = 0x141A73E8
private const val PIN_RED = 0xFFE5484D.toInt()
private const val PIN_SELECTED_HALO = 0x4DE5484D

private val MapTypes = listOf("Bản đồ", "Vệ tinh")
private val MapShape = RoundedCornerShape(22.dp)
private val ControlShape = RoundedCornerShape(4.dp)
private val PopupShape = RoundedCornerShape(10.dp)
private val NightActive = Color(0xFF483747)
private const val DAY_GROUND = 0xFFE5E3DF.toInt()
private const val NIGHT_GROUND = 0xFF161629.toInt()
private val NightTiles = ColorMatrixColorFilter(
    floatArrayOf(
        -0.2867f, -0.9645f, -0.0974f, 0f, 343.8908f,
        -0.3295f, -1.1084f, -0.1119f, 0f, 395.1999f,
        -0.3876f, -1.3040f, -0.1316f, 0f, 464.9290f,
        0f, 0f, 0f, 1f, 0f
    )
)

private val StreetTileSource = object : OnlineTileSourceBase(
    "SmartGuardOSM",
    0,
    19,
    256,
    ".png",
    arrayOf("https://tile.openstreetmap.org/")
) {
    override fun getTileURLString(pMapTileIndex: Long): String {
        val z = MapTileIndex.getZoom(pMapTileIndex)
        val x = MapTileIndex.getX(pMapTileIndex)
        val y = MapTileIndex.getY(pMapTileIndex)
        return "$baseUrl$z/$x/$y$mImageFilenameEnding"
    }
}

private val SatelliteTileSource = object : OnlineTileSourceBase(
    "SmartGuardEsriWorldImagery",
    0,
    19,
    256,
    "",
    arrayOf("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/")
) {
    override fun getTileURLString(pMapTileIndex: Long): String {
        val z = MapTileIndex.getZoom(pMapTileIndex)
        val x = MapTileIndex.getX(pMapTileIndex)
        val y = MapTileIndex.getY(pMapTileIndex)
        return "$baseUrl$z/$y/$x"
    }
}

@Composable
fun AreaMap(
    center: LatLng,
    alerts: List<AreaAlert>,
    selectedAlert: AreaAlert?,
    focusSeq: Int,
    large: Boolean,
    onToggleLarge: () -> Unit,
    onSelectAlert: (AreaAlert) -> Unit,
    onClearSelection: () -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val latestSelectAlert by rememberUpdatedState(onSelectAlert)
    var mapMode by remember { mutableIntStateOf(MODE_STREET) }
    var laidOut by remember { mutableStateOf(IntSize.Zero) }
    var fittedCenter by remember { mutableStateOf<LatLng?>(null) }

    val mapView = remember(context) {
        configureOsmdroid(context)
        MapView(context).apply {
            setTileSource(StreetTileSource)
            setMultiTouchControls(true)
            isTilesScaledToDpi = true
            minZoomLevel = 4.0
            maxZoomLevel = 19.0
            zoomController.setVisibility(CustomZoomButtonsController.Visibility.NEVER)
            controller.setZoom(13.5)
            controller.setCenter(GeoPoint(center.lat, center.lng))
            setOnTouchListener { view, event ->
                when (event.actionMasked) {
                    MotionEvent.ACTION_DOWN, MotionEvent.ACTION_MOVE ->
                        view.parent?.requestDisallowInterceptTouchEvent(true)
                    MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL ->
                        view.parent?.requestDisallowInterceptTouchEvent(false)
                }
                false
            }
        }
    }

    val drawables = remember(context) { MapDrawables(context) }

    DisposableEffect(lifecycleOwner, mapView) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> mapView.onResume()
                Lifecycle.Event.ON_PAUSE -> mapView.onPause()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            mapView.onPause()
            mapView.onDetach()
        }
    }

    val night = Water.Dark
    LaunchedEffect(mapMode, night) {
        val street = mapMode == MODE_STREET
        mapView.setTileSource(if (street) StreetTileSource else SatelliteTileSource)
        mapView.overlayManager.tilesOverlay.apply {
            setColorFilter(if (street && night) NightTiles else null)
            loadingBackgroundColor = if (night) NIGHT_GROUND else DAY_GROUND
            loadingLineColor = if (night) NIGHT_GROUND else DAY_GROUND
        }
        mapView.setBackgroundColor(if (night) NIGHT_GROUND else DAY_GROUND)
        mapView.invalidate()
    }

    LaunchedEffect(center, alerts, selectedAlert?.id) {
        renderOverlays(
            mapView = mapView,
            center = center,
            alerts = alerts,
            selectedId = selectedAlert?.id,
            drawables = drawables,
            onSelectAlert = { latestSelectAlert(it) }
        )
    }

    LaunchedEffect(center, laidOut) {
        if (laidOut == IntSize.Zero || (selectedAlert != null && fittedCenter == center)) return@LaunchedEffect
        fitCircle(mapView, center, animated = fittedCenter != null && fittedCenter != center)
        fittedCenter = center
    }

    LaunchedEffect(selectedAlert?.id, focusSeq) {
        val coords = selectedAlert?.coords ?: return@LaunchedEffect
        val targetZoom = max(mapView.zoomLevelDouble, 15.5)
        mapView.controller.animateTo(GeoPoint(coords.lat, coords.lng), targetZoom, 450L)
    }

    val pinCount = alerts.count { it.coords != null }
    val mapDescription = "Bản đồ: vòng tròn ${AreaAlert.AREA_RADIUS_KM} km và $pinCount điểm cảnh báo"

    Box(
        modifier = modifier
            .fillMaxWidth()
            .clip(MapShape)
            .border(1.dp, Color(0x73FFFFFF), MapShape)
    ) {
        AndroidView(
            factory = { mapView },
            modifier = Modifier
                .fillMaxSize()
                .onSizeChanged { laidOut = it }
                .semantics { contentDescription = mapDescription }
        )

        Row(modifier = Modifier.align(Alignment.TopStart).padding(10.dp).clip(ControlShape).background(ground()).selectableGroup()) {
            MapTypes.forEachIndexed { index, label ->
                val active = index == mapMode
                Text(
                    label,
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                    color = if (active) activeInk() else controlInk(),
                    modifier = Modifier
                        .background(if (active && night) NightActive else Color.Transparent)
                        .selectable(selected = active, role = Role.RadioButton, onClick = { mapMode = index })
                        .height(34.dp)
                        .wrapContentHeight(Alignment.CenterVertically)
                        .padding(horizontal = 13.dp)
                )
            }
        }

        MapControlButton(
            icon = if (large) WaterIcons.Shrink else WaterIcons.Expand,
            description = if (large) "Thu nhỏ khung bản đồ" else "Mở rộng khung bản đồ",
            onClick = onToggleLarge,
            modifier = Modifier.align(Alignment.TopEnd).padding(10.dp).clip(ControlShape)
        )

        if (selectedAlert == null) {
            Column(
                modifier = Modifier.align(Alignment.BottomEnd).padding(end = 10.dp, bottom = 24.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                MapControlButton(
                    icon = WaterIcons.Locate,
                    description = "Về tâm vị trí trên bản đồ",
                    onClick = { fitCircle(mapView, center, animated = true) },
                    modifier = Modifier.clip(CircleShape)
                )
                Column(modifier = Modifier.clip(ControlShape).background(ground())) {
                    MapControlButton(WaterIcons.Plus, "Phóng to bản đồ", onClick = { mapView.controller.zoomIn() })
                    Box(Modifier.padding(horizontal = 6.dp).size(width = 28.dp, height = 1.dp).background(controlInk().copy(alpha = 0.18f)))
                    MapControlButton(WaterIcons.Minus, "Thu nhỏ bản đồ", onClick = { mapView.controller.zoomOut() })
                }
            }
        } else {
            AlertPopup(
                alert = selectedAlert,
                onDismiss = onClearSelection,
                modifier = Modifier.align(Alignment.BottomCenter).padding(start = 10.dp, end = 10.dp, bottom = 24.dp)
            )
        }

        Text(
            text = if (mapMode == MODE_SATELLITE) ATTRIBUTION_SATELLITE else ATTRIBUTION_STREET,
            style = OrbCaptionStyle,
            color = controlInk(),
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.align(Alignment.BottomEnd).background(ground().copy(alpha = 0.8f)).padding(horizontal = 6.dp, vertical = 1.dp)
        )
    }
}

@Composable
private fun ground(): Color = if (Water.Dark) Color(NIGHT_GROUND) else Color.White

@Composable
private fun controlInk(): Color = if (Water.Dark) Color(0xFFF9F5FF) else Color(0xFF5F6368)

@Composable
private fun activeInk(): Color = if (Water.Dark) Water.Link else Color(0xFF202124)

@Composable
private fun MapControlButton(icon: ImageVector, description: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .size(40.dp)
            .background(ground())
            .clickable(role = Role.Button, onClick = onClick)
            .semantics { contentDescription = description },
        contentAlignment = Alignment.Center
    ) {
        Icon(icon, contentDescription = null, tint = controlInk(), modifier = Modifier.size(18.dp))
    }
}

@Composable
private fun AlertPopup(alert: AreaAlert, onDismiss: () -> Unit, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    Row(
        modifier = modifier
            .clip(PopupShape)
            .background(ground())
            .pointerInput(Unit) { detectTapGestures { } }
            .padding(start = 14.dp, top = 4.dp, bottom = 6.dp)
            .semantics { liveRegion = LiveRegionMode.Polite }
    ) {
        Column(
            modifier = Modifier.weight(1f, fill = false).padding(top = 8.dp),
            verticalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Text(
                alert.title,
                style = MaterialTheme.typography.labelMedium,
                color = if (Water.Dark) Color(0xFFFFF9F4) else Color(0xFF202124),
                maxLines = 3,
                overflow = TextOverflow.Ellipsis
            )
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(8.dp).clip(CircleShape).background(alert.tone.bar()))
                Text(alert.metaLine, style = TinyStyle, color = controlInk())
            }
            if (alert.coords != null) {
                Text(
                    "Mở trên Google Maps",
                    style = TinyStyle,
                    fontWeight = FontWeight.SemiBold,
                    color = if (Water.Dark) Water.Link else Color(USER_BLUE),
                    modifier = Modifier
                        .clickable(role = Role.Button) { openInGoogleMaps(context, alert.coords) }
                        .heightIn(min = 32.dp)
                        .wrapContentHeight(Alignment.CenterVertically)
                )
            }
        }
        Box(
            modifier = Modifier
                .size(44.dp)
                .clip(CircleShape)
                .clickable(role = Role.Button, onClick = onDismiss)
                .semantics { contentDescription = "Đóng thông tin cảnh báo" },
            contentAlignment = Alignment.Center
        ) {
            Icon(WaterIcons.Close, contentDescription = null, tint = controlInk(), modifier = Modifier.size(16.dp))
        }
    }
}

private class MapDrawables(context: Context) {
    private val density = context.resources.displayMetrics.density
    val centerDot: BitmapDrawable = circleDrawable(
        context = context,
        sizeDp = 24f,
        dotRadiusDp = 7.5f,
        strokeDp = 2.5f,
        fillColor = USER_BLUE,
        haloColor = null
    )
    val alertPin: BitmapDrawable = circleDrawable(
        context = context,
        sizeDp = 44f,
        dotRadiusDp = 8.5f,
        strokeDp = 2.5f,
        fillColor = PIN_RED,
        haloColor = null
    )
    val selectedPin: BitmapDrawable = circleDrawable(
        context = context,
        sizeDp = 48f,
        dotRadiusDp = 10f,
        strokeDp = 3f,
        fillColor = PIN_RED,
        haloColor = PIN_SELECTED_HALO
    )

    private fun circleDrawable(
        context: Context,
        sizeDp: Float,
        dotRadiusDp: Float,
        strokeDp: Float,
        fillColor: Int,
        haloColor: Int?
    ): BitmapDrawable {
        val px = (sizeDp * density).roundToInt().coerceAtLeast(1)
        val bitmap = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val cx = px / 2f
        val cy = px / 2f
        val dotRadius = dotRadiusDp * density
        val stroke = strokeDp * density
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)

        if (haloColor != null) {
            paint.style = Paint.Style.FILL
            paint.color = haloColor
            canvas.drawCircle(cx, cy, dotRadius + stroke + 5f * density, paint)
        }

        paint.style = Paint.Style.FILL
        paint.color = fillColor
        canvas.drawCircle(cx, cy, dotRadius, paint)

        paint.style = Paint.Style.STROKE
        paint.color = AndroidColor.WHITE
        paint.strokeWidth = stroke
        canvas.drawCircle(cx, cy, dotRadius, paint)

        return BitmapDrawable(context.resources, bitmap)
    }
}

private fun configureOsmdroid(context: Context) {
    val config = Configuration.getInstance()
    val base = File(context.cacheDir, "osmdroid")
    val tiles = File(base, "tiles")
    base.mkdirs()
    tiles.mkdirs()
    config.userAgentValue = context.packageName
    config.osmdroidBasePath = base
    config.osmdroidTileCache = tiles
}

private fun renderOverlays(
    mapView: MapView,
    center: LatLng,
    alerts: List<AreaAlert>,
    selectedId: String?,
    drawables: MapDrawables,
    onSelectAlert: (AreaAlert) -> Unit
) {
    val density = mapView.resources.displayMetrics.density
    val centerPoint = GeoPoint(center.lat, center.lng)
    mapView.overlays.clear()

    val circle = Polygon(mapView).apply {
        points = Polygon.pointsAsCircle(centerPoint, AreaAlert.AREA_RADIUS_METERS)
        fillPaint.color = USER_CIRCLE_FILL
        outlinePaint.color = USER_BLUE
        outlinePaint.strokeWidth = 2f * density
        infoWindow = null
        setOnClickListener { _, _, _ -> false }
    }
    mapView.overlays.add(circle)

    val centerMarker = Marker(mapView).apply {
        position = centerPoint
        setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
        icon = drawables.centerDot
        infoWindow = null
        setOnMarkerClickListener { _, _ -> true }
    }
    mapView.overlays.add(centerMarker)

    alerts.forEach { alert ->
        val coords = alert.coords ?: return@forEach
        val marker = Marker(mapView).apply {
            position = GeoPoint(coords.lat, coords.lng)
            setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
            icon = if (alert.id == selectedId) drawables.selectedPin else drawables.alertPin
            infoWindow = null
            setOnMarkerClickListener { _, _ ->
                onSelectAlert(alert)
                true
            }
        }
        mapView.overlays.add(marker)
    }

    mapView.invalidate()
}

private fun fitCircle(mapView: MapView, center: LatLng, animated: Boolean) {
    val points = Polygon.pointsAsCircle(GeoPoint(center.lat, center.lng), AreaAlert.AREA_RADIUS_METERS)
    val bounds = BoundingBox.fromGeoPointsSafe(points)
    val padding = (20f * mapView.resources.displayMetrics.density).roundToInt()
    if (mapView.width > 0 && mapView.height > 0) {
        mapView.zoomToBoundingBox(bounds, animated, padding)
    } else {
        mapView.addOnFirstLayoutListener { _, _, _, _, _ ->
            mapView.zoomToBoundingBox(bounds, false, padding)
        }
    }
}

private fun openInGoogleMaps(context: Context, coords: LatLng) {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(AreaAlert.googleMapsUrl(coords))).apply {
        if (context !is Activity) addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    runCatching { context.startActivity(intent) }
}
