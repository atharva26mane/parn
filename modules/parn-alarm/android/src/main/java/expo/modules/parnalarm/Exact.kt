package expo.modules.parnalarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.os.Build

/**
 * Exact alarms when the phone allows them (Android 12+: "Alarms and reminders" for Parn, USE_EXACT_ALARM or
 * SCHEDULE_EXACT_ALARM in the manifest), so a reminder rings on its minute, like Daily Log Next's WaterReminders.
 * Otherwise, or if Android refuses, the inexact alarm Parn used before (setAndAllowWhileIdle).
 */
object Exact {
  /** True when Parn may set exact alarms. Always true before Android 12. */
  fun can(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
    return try {
      (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager).canScheduleExactAlarms()
    } catch (e: Exception) {
      false
    }
  }

  /** Sets a wake-up alarm at `atMs`: exact when allowed, else inexact. */
  fun set(context: Context, atMs: Long, pi: PendingIntent) {
    val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    if (can(context)) {
      try {
        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, pi)
        return
      } catch (e: SecurityException) {
        // The permission was taken back between the check and the call: fall back to inexact.
      }
    }
    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, pi)
  }
}
