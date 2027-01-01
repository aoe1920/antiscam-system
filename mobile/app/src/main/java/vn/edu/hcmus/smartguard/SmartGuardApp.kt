package vn.edu.hcmus.smartguard

import android.app.Application
import com.google.gson.Gson
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.data.local.AreaAlertStore
import vn.edu.hcmus.smartguard.data.local.LocalOfflineBlacklist
import vn.edu.hcmus.smartguard.data.local.ProtectionStore
import vn.edu.hcmus.smartguard.data.local.SessionStore
import vn.edu.hcmus.smartguard.data.local.TextScaleStore
import vn.edu.hcmus.smartguard.data.local.ThemeStore
import vn.edu.hcmus.smartguard.service.notification.ListenerRebinder

class SmartGuardApp : Application() {
    override fun onCreate() {
        super.onCreate()
        RedAlertOverlayManager.ensureChannel(this)
        SessionStore.install(this)
        ThemeStore.install(this)
        TextScaleStore.install(this)
        ProtectionStore.install(this)
        AreaAlertStore.load(this)
        LocalOfflineBlacklist.install(this)
        ListenerRebinder.ensureBound(this)
        if (LocalOfflineBlacklist.currentUpdatedAtMs() == 0L) {
            runCatching {
                assets.open("offline_blacklist.json").bufferedReader().use { reader ->
                    val list = Gson().fromJson(reader, Array<String>::class.java)
                    LocalOfflineBlacklist.setNumbers(list?.toList().orEmpty())
                }
            }
        }
    }
}
