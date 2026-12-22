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
 * Set again after a reboot, and daily ones keep their local time after a clock or time-zone change (CallReceiver).
 */
object Buzz {
  private const val PREFS = "parn_alarm_v1"
  const val ACTION = "expo.modules.parnalarm.BUZZ"
  const val EXTRA_ID = "id"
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
    schedule(context, id, atMs, daily, if (daily) Daily.hmOf(atMs) else null)
  }

  /** Saved as "at|daily|HH:mm": a daily buzz keeps its local time when it moves to its next day. */
  private fun schedule(context: Context, id: String, atMs: Long, daily: Boolean, hm: String?) {
    val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, intentFor(context, id))
    val saved = if (daily && hm != null) "$atMs|1|$hm" else "$atMs|${if (daily) 1 else 0}"
    prefs(context).edit().putString(id, saved).apply()
  }

  private class Saved(val at: Long, val daily: Boolean, val hm: String)

  private fun parse(raw: Any?): Saved? {
    val parts = (raw as? String)?.split("|") ?: return null
    val at = parts.getOrNull(0)?.toLongOrNull() ?: return null
    val daily = parts.getOrNull(1) == "1"
    // Older saves have no local time: work it out from the last time.
    val hm = parts.getOrNull(2)?.takeIf { Daily.minutes(it) >= 0 } ?: Daily.hmOf(at)
    return Saved(at, daily, hm)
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

  /** Called when an alarm went off: a daily one is set again for its next day, any other is forgotten. */
  fun fired(context: Context, id: String) {
    val saved = parse(prefs(context).getString(id, null)) ?: return
    if (saved.daily) {
      val next = Daily.next(saved.hm, maxOf(System.currentTimeMillis(), saved.at))
      if (next > 0) schedule(context, id, next, true, saved.hm)
    } else {
      prefs(context).edit().remove(id).apply()
    }
  }

  /** After a reboot or an app update the alarms are gone: set them again. A one-off whose time passed is dropped. */
  fun rescheduleAll(context: Context) {
    val now = System.currentTimeMillis()
    for ((id, raw) in prefs(context).all) {
      val saved = parse(raw) ?: continue
      if (saved.at > now) {
        schedule(context, id, saved.at, saved.daily, saved.hm)
      } else if (saved.daily) {
        val next = Daily.next(saved.hm, now)
        if (next > 0) schedule(context, id, next, true, saved.hm)
      } else {
        prefs(context).edit().remove(id).apply()
      }
    }
  }

  /** The clock or the time zone changed: daily buzzes move back to their local time. One-offs keep their moment. */
  fun retime(context: Context) {
    val now = System.currentTimeMillis()
    for ((id, raw) in prefs(context).all) {
      val saved = parse(raw) ?: continue
      if (!saved.daily) continue
      val next = Daily.next(saved.hm, now - 60_000L)
      if (next > 0) schedule(context, id, next, true, saved.hm)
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
