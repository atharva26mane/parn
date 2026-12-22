package expo.modules.parnalarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Home screen widgets get Android's own update only every 30 minutes, so "next sip" could be up to 30 minutes old.
 * Like Daily Log Next, a 15-minute inexact tick sends Parn's widgets the same update Android sends
 * (APPWIDGET_UPDATE, which runs the widget task's WIDGET_UPDATE). It does not wake the phone (RTC): it only comes
 * while the phone is awake. It stops by itself when no such widget is on the home screen, and comes back after a
 * reboot while it is on. No permission needed.
 */
object WidgetTick {
  private const val PREFS = "parn_widget_tick_v1"
  private const val KEY_ON = "on"
  const val ACTION = "expo.modules.parnalarm.WIDGET_TICK"
  private const val CODE = 7041
  /** Widgets whose picture does not change with the clock (they only show their buttons): no tick for them. */
  private val SKIP = setOf("ParnQuick", "ParnUrine", "ParnSignals")

  private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
  private fun alarms(c: Context) = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager

  private fun pending(c: Context, flag: Int): PendingIntent? {
    val intent = Intent(c, WidgetTickReceiver::class.java).setAction(ACTION)
    return PendingIntent.getBroadcast(c, CODE, intent, flag or PendingIntent.FLAG_IMMUTABLE)
  }

  /** Turns the tick on. Safe to call often: a tick already running keeps its rhythm. */
  fun start(c: Context) {
    prefs(c).edit().putBoolean(KEY_ON, true).apply()
    if (pending(c, PendingIntent.FLAG_NO_CREATE) != null) return
    arm(c)
  }

  fun stop(c: Context) {
    prefs(c).edit().putBoolean(KEY_ON, false).apply()
    val pi = pending(c, PendingIntent.FLAG_NO_CREATE) ?: return
    alarms(c).cancel(pi)
    pi.cancel()
  }

  /** After a reboot or an app update: on again if it was on. */
  fun restore(c: Context) {
    if (prefs(c).getBoolean(KEY_ON, false)) arm(c)
  }

  private fun arm(c: Context) {
    val pi = pending(c, PendingIntent.FLAG_UPDATE_CURRENT) ?: return
    val every = AlarmManager.INTERVAL_FIFTEEN_MINUTES
    alarms(c).setInexactRepeating(AlarmManager.RTC, System.currentTimeMillis() + every, every, pi)
  }

  /** Sends the update to every Parn widget on the home screen that shows the time of day. Returns how many got it. */
  fun tick(c: Context): Int {
    val manager = AppWidgetManager.getInstance(c) ?: return 0
    var sent = 0
    for (info in manager.getInstalledProvidersForPackage(c.packageName, null)) {
      val provider = info.provider ?: continue
      if (provider.className.substringAfterLast('.') in SKIP) continue
      val ids = manager.getAppWidgetIds(provider) ?: continue
      if (ids.isEmpty()) continue
      val update = Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
        .setComponent(provider)
        .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
      c.sendBroadcast(update)
      sent += ids.size
    }
    return sent
  }
}

/** The 15-minute widget tick went off. */
class WidgetTickReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != WidgetTick.ACTION) return
    val app = context.applicationContext
    val sent = runCatching { WidgetTick.tick(app) }.getOrDefault(-1)
    // No widget that shows the time is on the home screen: stop until the app turns the tick on again.
    if (sent == 0) runCatching { WidgetTick.stop(app) }
  }
}
