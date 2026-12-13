package expo.modules.parnalarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** A call-like alert's time came, its time ran out, or the phone restarted (alarms are lost on a reboot). */
class CallReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val app = context.applicationContext
    when (intent.action) {
      Call.ACTION_FIRE -> {
        val id = intent.getStringExtra(Call.EXTRA_ID) ?: return
        val spec = Call.fired(app, id) ?: return
        runCatching { Call.show(app, id, spec) }
      }
      Call.ACTION_EXPIRE -> {
        val id = intent.getStringExtra(Call.EXTRA_ID) ?: return
        runCatching { Call.expire(app, id) }
      }
      Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> {
        runCatching { Call.rescheduleAll(app) }
      }
    }
  }
}
