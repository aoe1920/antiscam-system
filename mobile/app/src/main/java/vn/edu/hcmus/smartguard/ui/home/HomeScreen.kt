package vn.edu.hcmus.smartguard.ui.home

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.List
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.app.ActivityCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import vn.edu.hcmus.smartguard.R
import vn.edu.hcmus.smartguard.domain.SosStatus
import vn.edu.hcmus.smartguard.ui.MainActivity
import vn.edu.hcmus.smartguard.ui.qr.VietQrScannerDialog
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.water.WaterBackground
import vn.edu.hcmus.smartguard.ui.water.WaterTab
import vn.edu.hcmus.smartguard.ui.water.WaterTabBar
import vn.edu.hcmus.smartguard.ui.water.glass

private const val TAB_OVERVIEW = 0
private const val TAB_LOOKUP = 1
private const val TAB_HISTORY = 2

private val Tabs = listOf(
    WaterTab("Trang chủ", Icons.Filled.Home),
    WaterTab("Tra cứu", Icons.Filled.Search),
    WaterTab("Lịch sử", Icons.AutoMirrored.Filled.List),
    WaterTab("Gia đình", Icons.Filled.Person)
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun HomeScreen(activity: MainActivity) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val lifecycleOwner = LocalLifecycleOwner.current
    val focusManager = LocalFocusManager.current

    val controller = remember { HomeController(context, scope) }
    val sos by controller.sos.collectAsState()
    var tab by rememberSaveable { mutableIntStateOf(TAB_OVERVIEW) }
    var permissions by remember { mutableStateOf(PermissionChecker.read(context)) }
    var runtimePermanentlyDenied by remember { mutableStateOf(false) }
    var showQrScanner by remember { mutableStateOf(false) }
    val scrollStates = Tabs.map { rememberScrollState() }

    fun act(action: () -> Unit) {
        focusManager.clearFocus()
        controller.clearSosResult()
        action()
    }

    val sendSos: () -> Unit = {
        focusManager.clearFocus()
        controller.sendSos()
    }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                permissions = PermissionChecker.read(context)
                controller.refreshBanner()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    val runtimePermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        permissions = PermissionChecker.read(context)

        val stillMissing = PermissionChecker.missingRuntimePermissions(context)
        runtimePermanentlyDenied = stillMissing.isNotEmpty() &&
            stillMissing.none { ActivityCompat.shouldShowRequestPermissionRationale(activity, it) }
    }

    val packageUri = Uri.parse("package:${context.packageName}")
    val permissionActions = PermissionActions(
        callScreening = { activity.requestCallScreeningRole() },
        notificationListener = { context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) },
        overlay = { context.startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, packageUri)) },
        runtime = {
            val missing = PermissionChecker.missingRuntimePermissions(context)
            if (runtimePermanentlyDenied) {
                context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri))
            } else if (missing.isNotEmpty()) {
                runtimePermissionLauncher.launch(missing)
            }
        },
        runtimeLabel = if (runtimePermanentlyDenied) "Cài đặt" else "Cấp"
    )

    if (showQrScanner) {
        VietQrScannerDialog(
            onQrDetected = { rawQr ->
                showQrScanner = false
                controller.onQrScanned(rawQr)
            },
            onDismiss = { showQrScanner = false }
        )
    }

    WaterBackground {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .safeDrawingPadding()
                .padding(horizontal = 16.dp)
        ) {
            TabContent(scrollStates[tab], Modifier.weight(1f)) {
                BrandPill()
                when (tab) {
                    TAB_OVERVIEW -> OverviewTab(
                        permissions = permissions,
                        actions = permissionActions,
                        banner = controller.banner,
                        attachedEntity = controller.query,
                        sosEnabled = !sos.sending,
                        onSos = sendSos
                    )
                    TAB_LOOKUP -> LookupTab(
                        controller = controller,
                        sosEnabled = !sos.sending,
                        onLookup = { act(controller::lookup) },
                        onScanQr = { act { showQrScanner = true } },
                        onSos = sendSos
                    )
                    TAB_HISTORY -> HistoryTab(controller) { act { controller.loadHistory() } }
                    else -> FamilyTab(
                        controller = controller,
                        onSave = { act(controller::saveMyPhone) },
                        onInvite = { act(controller::inviteGuardian) },
                        onConfirm = { act(controller::confirmProtected) }
                    )
                }
            }
            ResultBar(
                text = if (controller.loading) "Đang xử lý…" else controller.statusText,
                loading = controller.loading,
                sos = sos
            )
            if (!WindowInsets.isImeVisible) {
                WaterTabBar(
                    tabs = Tabs,
                    selected = tab,
                    onSelect = {
                        focusManager.clearFocus()
                        tab = it
                    },
                    modifier = Modifier.padding(bottom = 10.dp)
                )
            }
        }
    }
}

@Composable
private fun TabContent(scroll: ScrollState, modifier: Modifier, content: @Composable () -> Unit) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .verticalScroll(scroll)
            .padding(vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) { content() }
}

@Composable
private fun BrandPill() {
    Row(
        modifier = Modifier
            .glass(CircleShape)
            .padding(start = 8.dp, end = 20.dp, top = 8.dp, bottom = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Image(painterResource(R.drawable.brand_icon), contentDescription = null, modifier = Modifier.size(34.dp))
        Text("SmartGuard", style = MaterialTheme.typography.titleLarge, color = Water.Ink)
    }
}

@Composable
private fun ResultBar(text: String, loading: Boolean, sos: SosStatus) {
    val scroll = rememberScrollState()
    LaunchedEffect(sos) { scroll.scrollTo(0) }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 10.dp)
            .glass(RoundedCornerShape(24.dp))
            .heightIn(max = 200.dp)
            .verticalScroll(scroll)
            .padding(horizontal = 18.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        sos.text?.let { ResultLine(it, inProgress = sos.sending, fontWeight = FontWeight.SemiBold) }
        ResultLine(text, inProgress = loading)
    }
}

@Composable
private fun ResultLine(text: String, inProgress: Boolean, fontWeight: FontWeight? = null) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (inProgress) CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
        Text(
            text,
            modifier = Modifier.weight(1f),
            style = MaterialTheme.typography.bodyMedium,
            color = Water.Ink,
            fontWeight = fontWeight
        )
    }
}
