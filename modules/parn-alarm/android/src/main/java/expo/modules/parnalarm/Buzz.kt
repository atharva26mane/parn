package expo.modules.parnalarm

import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager

/**
 * A reminder notification does not vibrate while the phone is on silent: Android skips it.
 * So for each reminder we also set a quiet alarm at the same time. When it goes off and the phone is on
 * silent (not Do not disturb), we vibrate as an alarm, which Android allows on silent and in battery saver.
 * Inexact alarms only (setAndAllowWhileIdle), like the reminders themselves. No exact-alarm permission.
 */
object Buzz {
  private const val PREFS = "parn_alarm_v1"
  const val ACTION = "expo.modules.parnalarm.BUZZ"
  const val EXTRA_ID = "id"
  private const val DAY_MS = 24L * 60 * 60 * 1000
  /** Three long pulses, about 2.5 seconds in all. */
  val PATTERN = longArrayOf(0, 600, 300, 600, 300, 600)
  const val PATTERN_MS = 2400L

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun intentFor(context: Context, id: String): PendingIntent {
    val intent = Intent(context, BuzzReceiver::class.java)
      .setAction(ACTION)
      .setData(Uri.parse("parnalarm://buzz/" + Uri.encode(id)))
      .putExtra(EXTRA_ID, id)
    return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  fun schedule(context: Context, id: String, atMs: Long, daily: Boolean) {
    val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, intentFor(context, id))
    prefs(context).edit().putString(id, "$atMs|${if (daily) 1 else 0}").apply()
  }

  fun cancel(context: Context, id: String) {
    val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    am.cancel(intentFor(context, id))
    prefs(context).edit().remove(id).apply()
  }

  fun ids(context: Context): List<String> = prefs(context).all.keys.toList()

  fun cancelPrefix(context: Context, prefix: String) {
    ids(context).filter { it.startsWith(prefix) }.forEach { cancel(context, it) }
  }

  /** Called when an alarm went off: a daily one is set again for tomorrow, any other is forgotten. */
  fun fired(context: Context, id: String) {
    val saved = prefs(context).getString(id, null) ?: return
    val parts = saved.split("|")
    val daily = parts.getOrNull(1) == "1"
    val at = parts.getOrNull(0)?.toLongOrNull() ?: 0L
    if (daily) {
      var next = at + DAY_MS
      val now = System.currentTimeMillis()
      while (next <= now) next += DAY_MS
      schedule(context, id, next, true)
    } else {
      prefs(context).edit().remove(id).apply()
    }
  }

  /** True when the phone is on silent, not in Do not disturb, and Parn's notifications are on. */
  fun shouldBuzz(context: Context): Boolean {
    val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    return audio.ringerMode == AudioManager.RINGER_MODE_SILENT &&
      nm.currentInterruptionFilter == NotificationManager.INTERRUPTION_FILTER_ALL &&
      nm.areNotificationsEnabled()
  }

  fun vibrate(context: Context) {
    val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      (context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
    } else {
      @Suppress("DEPRECATION")
      context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
    }
    if (!vibrator.hasVibrator()) return
    val effect = VibrationEffect.createWaveform(PATTERN, -1)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      vibrator.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
    } else {
      val attrs = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
      @Suppress("DEPRECATION")
      vibrator.vibrate(effect, attrs)
    }
  }
}
