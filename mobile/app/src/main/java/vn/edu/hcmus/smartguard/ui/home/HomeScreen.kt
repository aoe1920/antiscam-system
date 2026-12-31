package vn.edu.hcmus.smartguard.ui.home

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.SystemClock
import android.provider.Settings
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.core.app.ActivityCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.delay
import vn.edu.hcmus.smartguard.R
import vn.edu.hcmus.smartguard.data.device.BackgroundProtectionIntents
import vn.edu.hcmus.smartguard.data.local.AlertSeenStore
import vn.edu.hcmus.smartguard.data.local.AreaAlertStore
import vn.edu.hcmus.smartguard.data.local.DayStatsStore
import vn.edu.hcmus.smartguard.data.local.SessionStore
import vn.edu.hcmus.smartguard.data.local.ThemeStore
import vn.edu.hcmus.smartguard.data.remote.SavedLookup
import vn.edu.hcmus.smartguard.domain.AccountMode
import vn.edu.hcmus.smartguard.domain.AccountPhone
import vn.edu.hcmus.smartguard.domain.HistoryEntry
import vn.edu.hcmus.smartguard.domain.LookupMode
import vn.edu.hcmus.smartguard.domain.SosStatus
import vn.edu.hcmus.smartguard.service.FamilySignal
import vn.edu.hcmus.smartguard.service.fcm.RegularNotifier
import vn.edu.hcmus.smartguard.ui.MainActivity
import vn.edu.hcmus.smartguard.ui.account.AccountButton
import vn.edu.hcmus.smartguard.ui.account.AccountController
import vn.edu.hcmus.smartguard.ui.account.AccountPanel
import vn.edu.hcmus.smartguard.ui.account.ProtectionLayers
import vn.edu.hcmus.smartguard.ui.account.SignInCard
import vn.edu.hcmus.smartguard.ui.area.AreaController
import vn.edu.hcmus.smartguard.ui.area.AreaSheet
import vn.edu.hcmus.smartguard.ui.family.FamilyController
import vn.edu.hcmus.smartguard.ui.family.FamilyTab
import vn.edu.hcmus.smartguard.ui.graph.EntityGraphView
import vn.edu.hcmus.smartguard.ui.lookup.ProtectionModeSheet
import vn.edu.hcmus.smartguard.ui.lookup.ResultDetailSheet
import vn.edu.hcmus.smartguard.ui.notify.NotifyBell
import vn.edu.hcmus.smartguard.ui.notify.NotifyPanel
import vn.edu.hcmus.smartguard.ui.overview.OverviewActions
import vn.edu.hcmus.smartguard.ui.overview.OverviewTab
import vn.edu.hcmus.smartguard.ui.overview.TodaySheet
import vn.edu.hcmus.smartguard.ui.qr.VietQrScannerDialog
import vn.edu.hcmus.smartguard.ui.report.ReportController
import vn.edu.hcmus.smartguard.ui.report.ReportTab
import vn.edu.hcmus.smartguard.ui.theme.Water
import vn.edu.hcmus.smartguard.ui.theme.WordmarkStyle
import vn.edu.hcmus.smartguard.ui.water.FrostCard
import vn.edu.hcmus.smartguard.ui.water.OrbitSwitch
import vn.edu.hcmus.smartguard.ui.water.WaterBackground
import vn.edu.hcmus.smartguard.ui.water.WaterIcons
import vn.edu.hcmus.smartguard.ui.water.WaterTab
import vn.edu.hcmus.smartguard.ui.water.WaterTabBar
import vn.edu.hcmus.smartguard.ui.water.frost
import vn.edu.hcmus.smartguard.ui.water.glass

private const val TAB_OVERVIEW = 0
private const val TAB_LOOKUP = 1
private const val TAB_REPORT = 2
private const val TAB_FAMILY = 3
private val TabBarGap = 12.dp

private val Tabs = listOf(
    WaterTab("Tổng quan", WaterIcons.Home),
    WaterTab("Kiểm chứng", WaterIcons.ShieldCheck),
    WaterTab("Tố cáo", WaterIcons.Flag),
    WaterTab("Gia đình", WaterIcons.Users)
)

private enum class HomeSheet { NOTIFY, AREA, ACCOUNT, TODAY, DETAIL, SCAN, SCAN_FAMILY, SETUP, PROTECTION, SAVED }

private class PermissionAsk(val wanted: List<String>, val couldExplain: Boolean, val settings: Intent, val at: Long = SystemClock.elapsedRealtime())

private const val SYNC_MS = 30_000L

private const val PREFS_ONBOARDING = "smartguard_onboarding"
private const val KEY_SETUP_SEEN = "permissions_setup_seen"

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun HomeScreen(
    activity: MainActivity,
    requestedTab: String? = null,
    requestedAreaAlertId: String? = null,
    onNavigationHandled: () -> Unit = {}
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val lifecycleOwner = LocalLifecycleOwner.current
    val focusManager = LocalFocusManager.current

    val controller = remember { HomeController(context, scope) }
    val reports = remember { ReportController(scope) }
    val area = remember { AreaController(context, scope) }
    val account = remember { AccountController(scope, onSignedIn = controller::followAccount) }
    val family = remember { FamilyController(scope, AlertSeenStore(context)) }
    val session by SessionStore.session.collectAsState()
    val expiredNotice by SessionStore.expiredNotice.collectAsState()
    val accountPhone = AccountPhone.of(session)
    val familySignal by FamilySignal.count.collectAsState()
    val sos by controller.sos.collectAsState()
    val todayFlow = remember { DayStatsStore.flow(context) }
    var onThisPhone by remember { mutableStateOf(DayStatsStore.today(context)) }
    val today = controller.accountToday?.forDay(onThisPhone.dayKey) ?: onThisPhone.countedLikeTheWeb().takeIf { controller.countOnThisPhone }
    var sheet by remember {
        val prefs = context.getSharedPreferences(PREFS_ONBOARDING, Context.MODE_PRIVATE)
        val initial = PermissionChecker.read(context)
        val openSetup = !prefs.getBoolean(KEY_SETUP_SEEN, false) && !PermissionChecker.coreReady(initial)
        mutableStateOf<HomeSheet?>(if (openSetup) HomeSheet.SETUP else null)
    }
    var tab by rememberSaveable { mutableIntStateOf(TAB_OVERVIEW) }
    var signingIn by rememberSaveable { mutableStateOf(false) }
    var permissions by remember { mutableStateOf(PermissionChecker.read(context)) }
    var asking by remember { mutableStateOf<PermissionAsk?>(null) }
    val areaOn by AreaAlertStore.enabled.collectAsState()
    var historyJump by remember { mutableIntStateOf(0) }
    var savedEntry by remember { mutableStateOf<HistoryEntry?>(null) }
    val scrollStates = Tabs.map { rememberScrollState() }
    val signInScroll = rememberScrollState()

    LaunchedEffect(requestedTab, requestedAreaAlertId) {
        if (requestedTab == RegularNotifier.TAB_FAMILY) {
            signingIn = false
            sheet = null
            tab = TAB_FAMILY
            family.refresh()
            onNavigationHandled()
        } else if (!requestedAreaAlertId.isNullOrBlank()) {
            area.focusAlert(requestedAreaAlertId)
            area.refresh()
            sheet = HomeSheet.AREA
            onNavigationHandled()
        }
    }

    fun act(action: () -> Unit) {
        focusManager.clearFocus()
        controller.clearSosResult()
        action()
    }

    fun open(next: Int) {
        focusManager.clearFocus()
        controller.clearStatus()
        historyJump = 0
        signingIn = false
        tab = next
        if (next == TAB_FAMILY) family.refresh()
        if (next == TAB_OVERVIEW || next == TAB_LOOKUP) controller.pollHistory()
    }

    fun show(next: HomeSheet) {
        focusManager.clearFocus()
        sheet = next
    }

    fun openAccount() {
        if (session?.isExpired() == false) {
            show(HomeSheet.ACCOUNT)
        } else {
            focusManager.clearFocus()
            sheet = null
            if (!signingIn) account.selectMode(AccountMode.LOGIN)
            signingIn = true
        }
    }

    BackHandler(enabled = signingIn && sheet == null) { signingIn = false }

    LaunchedEffect(accountPhone) {
        controller.followAccount(accountPhone)
        controller.pollHistory()
        family.follow(accountPhone)
    }
    LaunchedEffect(familySignal) { if (familySignal > 0) family.refreshAlerts() }
    LaunchedEffect(lifecycleOwner) {
        lifecycleOwner.lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) {
                onThisPhone = DayStatsStore.today(context)
                controller.pollHistory()
                family.poll()
                delay(SYNC_MS)
            }
        }
    }
    LaunchedEffect(todayFlow) {
        todayFlow.collect {
            if (it == onThisPhone) return@collect
            onThisPhone = it
            controller.reloadHistory()
        }
    }
    LaunchedEffect(reports.section, reports.reportStep, reports.reportReceipt, reports.disputeReceipt) {
        scrollStates[TAB_REPORT].scrollTo(0)
    }

    fun sendSos(aboutLookup: Boolean) {
        focusManager.clearFocus()
        controller.sendSos(aboutLookup)
    }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                permissions = PermissionChecker.read(context)
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    fun canExplain(wanted: List<String>) = wanted.any { ActivityCompat.shouldShowRequestPermissionRationale(activity, it) }

    val runtimePermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { answers ->
        permissions = PermissionChecker.read(context)
        val ask = asking ?: return@rememberLauncherForActivityResult
        asking = null
        val missing = ask.wanted.filter { answers[it] != true }
        val answeredInMs = SystemClock.elapsedRealtime() - ask.at
        if (PermissionChecker.androidRefusedToAsk(missing.isNotEmpty(), ask.couldExplain, canExplain(missing), answeredInMs)) {
            context.startActivity(ask.settings)
        }
    }

    fun askFor(wanted: List<String>, settings: Intent) {
        if (wanted.isEmpty()) {
            context.startActivity(settings)
        } else {
            asking = PermissionAsk(wanted, canExplain(wanted), settings)
            runtimePermissionLauncher.launch(wanted.toTypedArray())
        }
    }

    val packageUri = Uri.parse("package:${context.packageName}")
    val appSettings = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, packageUri)
    val notificationSettings = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
        .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
    val permissionActions = PermissionActions(
        callScreening = {
            if (permissions.callScreening) {
                context.startActivity(Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS))
            } else {
                activity.requestCallScreeningRole()
            }
        },
        hangUp = { askFor(PermissionChecker.missingHangUp(context), appSettings) },
        notificationListener = { context.startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)) },
        overlay = { context.startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, packageUri)) },
        notifications = { askFor(PermissionChecker.missingNotifications(context), notificationSettings) },
        locationAndContacts = { askFor(PermissionChecker.missingLocationAndContacts(context), appSettings) },
        allRuntime = {
            askFor(PermissionChecker.missingNotifications(context) + PermissionChecker.missingLocationAndContacts(context), appSettings)
        },
        autostart = { BackgroundProtectionIntents.openAutostart(context) },
        battery = { BackgroundProtectionIntents.openBattery(context) }
    )

    WaterBackground {
        val tabsVisible = !WindowInsets.isImeVisible
        val page = screenRoom()
        val sky = nightSky(page)
        var dockHeight by remember { mutableIntStateOf(0) }
        var tabBarHeight by remember { mutableIntStateOf(0) }
        Box(
            modifier = Modifier
                .fillMaxSize()
                .then(if (sheet != null) Modifier.clearAndSetSemantics { } else Modifier)
                .safeDrawingPadding()
        ) {
            TabContent(
                scroll = if (signingIn) signInScroll else scrollStates[tab],
                dockHeight = dockHeight,
                tabBarHeight = if (tabsVisible) tabBarHeight else 0,
                foot = { SiteFoot() }
            ) {
                TopBar(
                    dark = Water.Dark,
                    onTheme = ThemeStore::choose,
                    bell = { NotifyBell(family.unread) { show(HomeSheet.NOTIFY) } },
                    account = { AccountButton(::openAccount) }
                )
                if (!signingIn && expiredNotice != null) {
                    FrostCard(title = null, gap = 8.dp) {
                        DangerNote(expiredNotice.orEmpty())
                        vn.edu.hcmus.smartguard.ui.water.WaterButton("Đăng nhập lại", onClick = ::openAccount, compact = true)
                    }
                }
                Spacer(Modifier.height(12.dp + sky))
                if (signingIn) {
                    SignInCard(account) { signingIn = false }
                    FrostCard(title = null) { ProtectionLayers(permissions, permissionActions) }
                } else when (tab) {
                    TAB_OVERVIEW -> OverviewTab(
                        today = today,
                        dayKey = onThisPhone.dayKey,
                        areaOn = areaOn,
                        onArea = { AreaAlertStore.setEnabled(context, it) },
                        stage = page - if (sky > 0.dp) 300.dp else 230.dp,
                        sosEnabled = !sos.sending,
                        onSos = { sendSos(aboutLookup = false) },
                        actions = OverviewActions(
                            openToday = { show(HomeSheet.TODAY) },
                            openMap = { show(HomeSheet.AREA) },
                            lookup = {
                                controller.selectMode(it)
                                open(TAB_LOOKUP)
                            },
                            scanQr = {
                                controller.selectMode(LookupMode.QR)
                                open(TAB_LOOKUP)
                                show(HomeSheet.SCAN)
                            },
                            report = { open(TAB_REPORT) },
                            history = {
                                open(TAB_LOOKUP)
                                historyJump += 1
                            }
                        )
                    )
                    TAB_LOOKUP -> LookupTab(
                        controller = controller,
                        sosEnabled = !sos.sending,
                        onLookup = { act(controller::lookup) },
                        onScanQr = { act { show(HomeSheet.SCAN) } },
                        onProtection = { act { show(HomeSheet.PROTECTION) } },
                        onSos = { sendSos(aboutLookup = true) },
                        onDetail = { show(HomeSheet.DETAIL) },
                        onOpenSaved = {
                            savedEntry = it
                            show(HomeSheet.SAVED)
                        },
                        onReport = {
                            reports.prefill(it)
                            open(TAB_REPORT)
                        },
                        onSignIn = ::openAccount,
                        historyJump = historyJump
                    )
                    TAB_REPORT -> ReportTab(reports)
                    else -> FamilyTab(
                        family = family,
                        savedPhone = controller.userPhone,
                        onEditPhone = controller::editUserPhone,
                        onSavePhone = { act(controller::saveMyPhone) },
                        onSignIn = ::openAccount,
                        onScanInviteQr = { show(HomeSheet.SCAN_FAMILY) }
                    )
                }
            }
            Column(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .onSizeChanged { dockHeight = it.height }
                    .padding(horizontal = 16.dp)
            ) {
                StatusBar(
                    text = if (controller.loading && (signingIn || tab != TAB_LOOKUP)) "Đang xử lý…" else controller.statusText,
                    loading = controller.loading,
                    sos = sos
                )
                if (tabsVisible) {
                    WaterTabBar(
                        tabs = Tabs,
                        selected = if (signingIn) -1 else tab,
                        onSelect = ::open,
                        modifier = Modifier
                            .onSizeChanged { tabBarHeight = it.height }
                            .padding(bottom = TabBarGap)
                    )
                }
            }
        }

        val close = {
            if (sheet == HomeSheet.SETUP) {
                context.getSharedPreferences(PREFS_ONBOARDING, Context.MODE_PRIVATE)
                    .edit()
                    .putBoolean(KEY_SETUP_SEEN, true)
                    .apply()
            }
            sheet = null
        }
        when (sheet) {
            HomeSheet.NOTIFY -> NotifyPanel(
                family = family,
                area = area,
                alertsOn = permissions.notifications,
                onTurnOnAlerts = permissionActions.notifications,
                onSignIn = ::openAccount,
                onOpenFamily = {
                    close()
                    open(TAB_FAMILY)
                },
                onClose = close
            )
            HomeSheet.AREA -> AreaSheet(area, close)
            HomeSheet.ACCOUNT -> AccountPanel(permissions, permissionActions, close)
            HomeSheet.TODAY -> TodaySheet(today, onThisPhone.dayKey, controller.countOnThisPhone, close)
            HomeSheet.SETUP -> PermissionSetupSheet(permissions, permissionActions, close)
            HomeSheet.PROTECTION -> ProtectionModeSheet(
                selected = controller.protection.collectAsState().value,
                onSelect = controller::chooseProtection,
                onClose = close
            )
            HomeSheet.DETAIL -> controller.result?.let { outcome ->
                ResultDetailSheet(outcome, close) { outcome.graphKey?.let { EntityGraphView(it) } }
            }
            HomeSheet.SAVED -> savedEntry?.let { entry ->
                ResultDetailSheet(SavedLookup.outcomeOf(entry), close, savedNote = SavedLookup.noteOf(entry)) {}
            }
            HomeSheet.SCAN -> VietQrScannerDialog(
                onQrDetected = { rawQr ->
                    close()
                    controller.onQrScanned(rawQr)
                },
                onDismiss = close
            )
            HomeSheet.SCAN_FAMILY -> VietQrScannerDialog(
                onQrDetected = { rawQr ->
                    close()
                    family.inviteByCode(rawQr)
                },
                onDismiss = close
            )
            null -> Unit
        }
    }
}

@Composable
private fun TabContent(
    scroll: ScrollState,
    dockHeight: Int,
    tabBarHeight: Int,
    foot: @Composable () -> Unit,
    content: @Composable () -> Unit
) {
    val density = LocalDensity.current
    val dock = with(density) { dockHeight.toDp() }
    val hiddenPx = with(density) { ((tabBarHeight + TabBarGap.roundToPx()) / 2).coerceAtMost(dockHeight) }
    val hiddenBehindTabs = with(density) { hiddenPx.toDp() }
    BoxWithConstraints(modifier = Modifier.fillMaxSize().padding(bottom = hiddenBehindTabs)) {
        val room = maxHeight
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(scroll)
                .heightIn(min = room)
                .padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = dock - hiddenBehindTabs + 24.dp),
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            CompositionLocalProvider(LocalDockCover provides dockHeight - hiddenPx) {
                Column(verticalArrangement = Arrangement.spacedBy(18.dp)) { content() }
            }
            Box(Modifier.padding(top = 40.dp)) { foot() }
        }
    }
}

@Composable
private fun screenRoom(): Dp {
    val insets = WindowInsets.systemBars.asPaddingValues()
    val config = LocalConfiguration.current
    return config.screenHeightDp.dp + insets.calculateBottomPadding()
}

@Composable
private fun nightSky(page: Dp): Dp {
    val config = LocalConfiguration.current
    val upright = config.screenHeightDp > config.screenWidthDp && config.screenWidthDp <= 640
    return if (Water.Dark && upright) (page * 0.06f + 18.dp).coerceAtLeast(60.dp) else 0.dp
}

@Composable
private fun TopBar(dark: Boolean, onTheme: (Boolean) -> Unit, bell: @Composable () -> Unit, account: @Composable () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(5.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(modifier = Modifier.weight(1f)) { BrandPill(dark) }
        OrbitSwitch(dark = dark, onChange = onTheme)
        bell()
        account()
    }
}

@Composable
private fun BrandPill(dark: Boolean) {
    val room = LocalConfiguration.current.screenWidthDp / LocalDensity.current.fontScale
    val named = room > 370f
    Row(
        modifier = Modifier
            .heightIn(min = 46.dp)
            .glass(CircleShape)
            .semantics(mergeDescendants = true) { contentDescription = "SmartGuard" }
            .padding(start = 6.dp, end = if (named) 13.dp else 6.dp),
        horizontalArrangement = Arrangement.spacedBy(5.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Image(
            painterResource(if (dark) R.drawable.brand_mark_night else R.drawable.brand_mark_day),
            contentDescription = null,
            modifier = Modifier.size(34.dp)
        )
        if (named) Text("SmartGuard", style = WordmarkStyle, color = Color.White, maxLines = 1, modifier = Modifier.clearAndSetSemantics { })
    }
}

@Composable
private fun StatusBar(text: String?, loading: Boolean, sos: SosStatus) {
    if (text == null && sos.text == null) return
    val scroll = rememberScrollState()
    LaunchedEffect(sos) { scroll.scrollTo(0) }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 10.dp)
            .frost(RoundedCornerShape(24.dp))
            .semantics { liveRegion = LiveRegionMode.Polite }
            .heightIn(max = 200.dp)
            .verticalScroll(scroll)
            .padding(horizontal = 18.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        sos.text?.let { ResultLine(it, inProgress = sos.sending, fontWeight = FontWeight.SemiBold) }
        text?.let { ResultLine(it, inProgress = loading) }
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
