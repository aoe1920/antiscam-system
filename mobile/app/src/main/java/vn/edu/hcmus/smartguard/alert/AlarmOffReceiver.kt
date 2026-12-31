package vn.edu.hcmus.smartguard.alert

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class AlarmOffReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = RedAlertOverlayManager.stopAlarm(context)
}
