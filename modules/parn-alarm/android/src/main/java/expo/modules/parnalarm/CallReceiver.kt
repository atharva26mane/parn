package expo.modules.parnalarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.util.TimeZone

/**
 * A call-like alert's time came, its time ran out or its banner was swiped away; or the phone restarted (alarms are
 * lost on a reboot), the app was updated, the clock or time zone changed, or exact alarms were allowed. None of these needs a new permission.
 */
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
      Call.ACTION_DISMISS -> {
        val id = intent.getStringExtra(Call.EXTRA_ID) ?: return
        runCatching { Call.dismissed(app, id) }
      }
      Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED, QUICKBOOT, EXACT_ALLOWED -> {
        runCatching { Call.rescheduleAll(app) }
        runCatching { Buzz.rescheduleAll(app) }
        runCatching { WidgetTick.restore(app) }
      }
      Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED -> {
        // The new zone, also in a copy of the app that was already running (its saved default can be the old one).
        if (intent.action == Intent.ACTION_TIMEZONE_CHANGED) {
          val tz = intent.getStringExtra(EXTRA_TIME_ZONE)
          runCatching { TimeZone.setDefault(if (tz != null) TimeZone.getTimeZone(tz) else null) }
        }
        runCatching { Call.retime(app) }
        runCatching { Buzz.retime(app) }
      }
    }
  }

  companion object {
    /** Some phones send this instead of BOOT_COMPLETED after a quick restart. */
    const val QUICKBOOT = "android.intent.action.QUICKBOOT_POWERON"
    /** Android 12+: "Alarms and reminders" was just allowed. Set the alarms again so they become exact now. */
    const val EXACT_ALLOWED = "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED"
    const val EXTRA_TIME_ZONE = "time-zone"
  }
}
