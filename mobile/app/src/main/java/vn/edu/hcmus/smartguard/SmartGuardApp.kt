package vn.edu.hcmus.smartguard

import android.app.Application
import com.google.gson.Gson
import vn.edu.hcmus.smartguard.alert.RedAlertOverlayManager
import vn.edu.hcmus.smartguard.data.local.LocalOfflineBlacklist
import vn.edu.hcmus.smartguard.data.local.ProtectionStore
import vn.edu.hcmus.smartguard.data.local.SessionStore
import vn.edu.hcmus.smartguard.data.local.ThemeStore

class SmartGuardApp : Application() {
    override fun onCreate() {
        super.onCreate()
        RedAlertOverlayManager.ensureChannel(this)
        SessionStore.install(this)
        ThemeStore.install(this)
        ProtectionStore.install(this)
        runCatching {
            assets.open("offline_blacklist.json").bufferedReader().use { reader ->
                val list = Gson().fromJson(reader, Array<String>::class.java)
                LocalOfflineBlacklist.setNumbers(list?.toList().orEmpty())
            }
        }
    }
}
