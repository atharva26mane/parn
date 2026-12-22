package expo.modules.parnalarm

import android.app.AlarmManager
import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import org.json.JSONArray
import org.json.JSONObject

/**
 * Call-like alerts. JS hands over each alert (time, words, colours, the data its buttons need). We keep them in
 * SharedPreferences, set an inexact alarm for each, and set them again after a reboot (CallReceiver).
 *
 * When one goes off:
 * - Do not disturb on: a quiet, normal notification with the two buttons. No sound, no vibration.
 * - Phone locked or screen off, and full-screen alerts allowed: a full-screen alert over the lock screen (CallActivity).
 * - Otherwise (phone in use, or full-screen alerts not allowed): a heads-up notification.
 * In both cases the phone buzzes as an alarm (CallBuzz), so it also vibrates on silent, for the whole length:
 * 1 s on, 0.6 s off, until a button is pressed, the screen is tapped, a volume key is pressed, the banner is swiped
 * away or `stopMs` runs out (like Daily Log Next). When the time runs out only the buzz stops: the alert screen stays
 * with its buttons, and the notification list keeps a quiet copy, buttons and all. No sound in any case.
 * Daily alerts keep their local time (Daily), also after a reboot and a clock or time-zone change (CallReceiver).
 */
object Call {
  private const val PREFS = "parn_call_v1"
  private const val ACTIVE = "parn_call_active_v1"
  private const val INBOX = "parn_call_inbox_v1"
  const val ACTION_FIRE = "expo.modules.parnalarm.CALL_FIRE"
  const val ACTION_EXPIRE = "expo.modules.parnalarm.CALL_EXPIRE"
  /** The banner was swiped away: stop the buzz, log nothing. */
  const val ACTION_DISMISS = "expo.modules.parnalarm.CALL_DISMISS"
  /** Ids of alerts shown at once from Settings ("Try a call-like alert"). JS ignores their presses (data kind "test"). */
  const val TEST_PREFIX = "parncall-test:"
  const val ACTION_DONE = "done"
  const val ACTION_SNOOZE = "snooze"
  const val EXTRA_ID = "id"
  const val EXTRA_ACTION = "action"
  /** The first call channel vibrated by itself; Android cannot change that later, so it is replaced by CH_CALL. */
  private const val CH_LOUD_OLD = "parn-call-v1"
  /** Heads-up while the phone is in use. No sound and no channel vibration: the app buzzes itself (CallBuzz). */
  private const val CH_CALL = "parn-call-v2"
  private const val CH_FULL = "parn-call-full-v1"
  private const val CH_QUIET = "parn-call-quiet-v1"

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
  private fun active(context: Context) = context.getSharedPreferences(ACTIVE, Context.MODE_PRIVATE)
  private fun inbox(context: Context) = context.getSharedPreferences(INBOX, Context.MODE_PRIVATE)

  private fun alarms(context: Context) = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
  private fun notifications(context: Context) = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  /** Each alert gets its own PendingIntent: the id goes in the data Uri, which makes them distinct. */
  private fun broadcast(context: Context, action: String, id: String): PendingIntent {
    val intent = Intent(context, CallReceiver::class.java)
      .setAction(action)
      .setData(Uri.parse("parncall://${action.substringAfterLast('.')}/" + Uri.encode(id)))
      .putExtra(EXTRA_ID, id)
    return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  fun actionIntent(context: Context, action: String, id: String): PendingIntent {
    val intent = Intent(context, CallActionReceiver::class.java)
      .setAction("expo.modules.parnalarm.CALL_ACTION")
      .setData(Uri.parse("parncall://action/$action/" + Uri.encode(id)))
      .putExtra(EXTRA_ID, id)
      .putExtra(EXTRA_ACTION, action)
    return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun screenIntent(context: Context, id: String): PendingIntent {
    val intent = Intent(context, CallActivity::class.java)
      .setData(Uri.parse("parncall://screen/" + Uri.encode(id)))
      .putExtra(EXTRA_ID, id)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_USER_ACTION)
    return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  // ---- Schedule ----

  fun schedule(context: Context, id: String, atMs: Long, daily: Boolean, spec: String) {
    schedule(context, id, atMs, daily, spec, if (daily) Daily.hmOf(atMs) else null)
  }

  /** `hm` is a daily alert's local time ("09:00"); it stays the same when the alert moves to its next day. */
  private fun schedule(context: Context, id: String, atMs: Long, daily: Boolean, spec: String, hm: String?) {
    JSONObject(spec) // throws on bad JSON before anything is saved
    alarms(context).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, broadcast(context, ACTION_FIRE, id))
    val saved = JSONObject().put("at", atMs).put("daily", daily).put("spec", spec)
    if (daily && hm != null) saved.put("hm", hm)
    prefs(context).edit().putString(id, saved.toString()).apply()
  }

  /** A daily alert's local time: saved, or (older saves) worked out from its last time. */
  private fun hmOf(saved: JSONObject): String =
    saved.optString("hm", "").ifEmpty { Daily.hmOf(saved.optLong("at")) }

  fun cancel(context: Context, id: String) {
    alarms(context).cancel(broadcast(context, ACTION_FIRE, id))
    prefs(context).edit().remove(id).apply()
  }

  fun cancelPrefix(context: Context, prefix: String) {
    prefs(context).all.keys.filter { it.startsWith(prefix) }.forEach { cancel(context, it) }
  }

  /** What is scheduled, as JSON: [{ id, at, daily, data }]. */
  fun list(context: Context): String {
    val out = JSONArray()
    for ((id, raw) in prefs(context).all) {
      val saved = runCatching { JSONObject(raw as String) }.getOrNull() ?: continue
      val spec = runCatching { JSONObject(saved.getString("spec")) }.getOrNull() ?: continue
      out.put(JSONObject().put("id", id).put("at", saved.optLong("at")).put("daily", saved.optBoolean("daily")).put("data", spec.optString("data", "")))
    }
    return out.toString()
  }

  /** After a reboot or an app update: alarms are gone, so set them again. A one-off whose time passed is dropped. */
  fun rescheduleAll(context: Context) {
    val now = System.currentTimeMillis()
    for ((id, raw) in prefs(context).all) {
      runCatching {
        val saved = JSONObject(raw as String)
        val daily = saved.optBoolean("daily")
        var at = saved.optLong("at")
        val hm = if (daily) hmOf(saved) else null
        if (at <= now) {
          if (!daily) {
            prefs(context).edit().remove(id).apply()
            return@runCatching
          }
          at = Daily.next(hm, now)
        }
        if (at > 0) schedule(context, id, at, daily, saved.getString("spec"), hm)
      }
    }
  }

  /**
   * The clock was set by hand or the phone moved to another time zone (travel, daylight saving): daily alerts move
   * back to their local time (9:00 stays 9:00), from now on. One-off alerts keep their moment; the app rebuilds
   * them when it opens.
   */
  fun retime(context: Context) {
    val now = System.currentTimeMillis()
    for ((id, raw) in prefs(context).all) {
      runCatching {
        val saved = JSONObject(raw as String)
        if (!saved.optBoolean("daily")) return@runCatching
        val hm = hmOf(saved)
        val at = Daily.next(hm, now - 60_000L)
        if (at > 0) schedule(context, id, at, true, saved.getString("spec"), hm)
      }
    }
  }

  /** An alarm went off: a daily alert is set again for its next day, any other is forgotten. Returns its words and data. */
  fun fired(context: Context, id: String): JSONObject? {
    val raw = prefs(context).getString(id, null) ?: return null
    val saved = runCatching { JSONObject(raw) }.getOrNull() ?: return null
    val spec = runCatching { JSONObject(saved.getString("spec")) }.getOrNull() ?: return null
    if (saved.optBoolean("daily")) {
      val hm = hmOf(saved)
      val next = Daily.next(hm, maxOf(System.currentTimeMillis(), saved.optLong("at")))
      if (next > 0) schedule(context, id, next, true, saved.getString("spec"), hm)
    } else {
      prefs(context).edit().remove(id).apply()
    }
    return spec
  }

  // ---- Show ----

  fun canFullScreen(context: Context): Boolean =
    if (Build.VERSION.SDK_INT >= 34) notifications(context).canUseFullScreenIntent() else true

  private fun doNotDisturb(context: Context): Boolean =
    notifications(context).currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_ALL

  /** The phone is locked or its screen is off: the only time Android opens a full-screen alert instead of a banner. */
  private fun notInUse(context: Context): Boolean {
    val power = context.getSystemService(Context.POWER_SERVICE) as PowerManager
    val keyguard = context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    return !power.isInteractive || keyguard.isKeyguardLocked
  }

  fun ensureChannels(context: Context, spec: JSONObject) {
    val names = spec.optJSONObject("channels")
    val nm = notifications(context)
    // The old call channel vibrated by itself, which a volume key or a tap could not stop. Android cannot change a
    // channel's vibration later, so it is replaced.
    if (nm.getNotificationChannel(CH_LOUD_OLD) != null) runCatching { nm.deleteNotificationChannel(CH_LOUD_OLD) }
    val call = NotificationChannel(CH_CALL, names?.optString("loud") ?: "Call-like alerts", NotificationManager.IMPORTANCE_HIGH).apply {
      setSound(null, null)
      enableVibration(false)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    // The full-screen alert buzzes through the app too, so its channel does not vibrate.
    val full = NotificationChannel(CH_FULL, names?.optString("full") ?: "Full-screen alerts", NotificationManager.IMPORTANCE_HIGH).apply {
      setSound(null, null)
      enableVibration(false)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    val quiet = NotificationChannel(CH_QUIET, names?.optString("quiet") ?: "Quiet alerts", NotificationManager.IMPORTANCE_DEFAULT).apply {
      setSound(null, null)
      enableVibration(false)
    }
    nm.createNotificationChannels(listOf(call, full, quiet))
  }

  private fun smallIcon(context: Context): Int {
    val id = context.resources.getIdentifier("notification_icon", "drawable", context.packageName)
    return if (id != 0) id else context.applicationInfo.icon
  }

  fun dark(context: Context): Boolean =
    (context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES

  /** The theme colours JS sent, light or dark to match the phone. Falls back to plain system colours. */
  fun colors(context: Context, spec: JSONObject): JSONObject {
    val mode = spec.optString("mode", "system")
    val useDark = if (mode == "system") dark(context) else mode == "dark"
    return spec.optJSONObject(if (useDark) "dark" else "light") ?: JSONObject()
  }

  fun color(c: JSONObject, key: String, fallback: Int): Int =
    runCatching { Color.parseColor(c.getString(key)) }.getOrDefault(fallback)

  private fun tag(id: String) = "parncall:$id"
  private const val NOTE_ID = 7031

  private fun builder(context: Context, id: String, spec: JSONObject, channel: String): Notification.Builder {
    val c = colors(context, spec)
    return Notification.Builder(context, channel)
      .setSmallIcon(smallIcon(context))
      .setContentTitle(spec.optString("title"))
      .setContentText(spec.optString("body"))
      .setStyle(Notification.BigTextStyle().bigText(spec.optString("body")))
      .setCategory(Notification.CATEGORY_ALARM)
      .setColor(color(c, "accent", Color.DKGRAY))
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setAutoCancel(false)
      .setContentIntent(screenIntent(context, id))
      // Swiped away: the buzz stops, nothing is logged (Daily Log Next does the same).
      .setDeleteIntent(broadcast(context, ACTION_DISMISS, id))
      .addAction(Notification.Action.Builder(null, spec.optString("done", "Done"), actionIntent(context, ACTION_DONE, id)).build())
      .addAction(Notification.Action.Builder(null, spec.optString("snooze", "Snooze"), actionIntent(context, ACTION_SNOOZE, id)).build())
  }

  /** Shows the alert that just went off. */
  fun show(context: Context, id: String, spec: JSONObject) {
    show(context, id, spec, false)
  }

  /**
   * `openScreen`: the app is in front (Settings, "Try a call-like alert"), so the alert screen opens at once instead of
   * a banner, the way it looks when the phone is locked.
   */
  private fun show(context: Context, id: String, spec: JSONObject, openScreen: Boolean) {
    ensureChannels(context, spec)
    active(context).edit().putString(id, spec.toString()).apply()
    if (doNotDisturb(context)) {
      postQuiet(context, id, spec)
      return
    }
    val stopMs = spec.optLong("stopMs", 120_000L)
    if (openScreen || (notInUse(context) && canFullScreen(context))) {
      val note = builder(context, id, spec, CH_FULL)
        .setFullScreenIntent(screenIntent(context, id), true)
        .setOngoing(true)
        .build()
      // Android opens CallActivity over the lock screen from the full-screen intent.
      notifications(context).notify(tag(id), NOTE_ID, note)
      if (openScreen) {
        runCatching {
          context.startActivity(Intent(context, CallActivity::class.java)
            .setData(Uri.parse("parncall://screen/" + Uri.encode(id)))
            .putExtra(EXTRA_ID, id)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
      }
    } else {
      notifications(context).notify(tag(id), NOTE_ID, builder(context, id, spec, CH_CALL).build())
    }
    // Vibration only, as an alarm: also on silent, on the lock screen and on the banner, for the whole length.
    CallBuzz.start(context, id, stopMs)
    if (stopMs > 0) alarms(context).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + stopMs, broadcast(context, ACTION_EXPIRE, id))
  }

  /** Settings, "Try a call-like alert": shows one now, with the words, colours and length JS sent. Returns its id. */
  fun test(context: Context, spec: String): String {
    val json = JSONObject(spec)
    val id = TEST_PREFIX + System.currentTimeMillis()
    show(context, id, json, true)
    return id
  }

  fun postQuiet(context: Context, id: String, spec: JSONObject) {
    ensureChannels(context, spec)
    notifications(context).notify(tag(id), NOTE_ID, builder(context, id, spec, CH_QUIET).build())
  }

  /**
   * Time ran out and nobody pressed a button: only the buzz stops (it also ends by itself). The alert screen, if
   * showing, stays with its buttons; the notification list keeps a quiet copy, buttons and all.
   */
  fun expire(context: Context, id: String) {
    val spec = activeSpec(context, id) ?: return
    CallBuzz.stopFor(context, id)
    postQuiet(context, id, spec)
  }

  /** Back on the alert screen: the buzz stops, the screen closes, a quiet copy stays in the notification list. */
  fun leave(context: Context, id: String) {
    val spec = activeSpec(context, id)
    CallBuzz.stopFor(context, id)
    alarms(context).cancel(broadcast(context, ACTION_EXPIRE, id))
    CallActivity.close(id)
    if (spec != null) postQuiet(context, id, spec)
  }

  /** The banner was swiped away: the buzz stops and the alert is gone, unless its screen is still open. */
  fun dismissed(context: Context, id: String) {
    CallBuzz.stopFor(context, id)
    if (CallActivity.isShowing(id)) return
    alarms(context).cancel(broadcast(context, ACTION_EXPIRE, id))
    active(context).edit().remove(id).apply()
  }

  fun activeSpec(context: Context, id: String): JSONObject? =
    active(context).getString(id, null)?.let { runCatching { JSONObject(it) }.getOrNull() }

  /** A button was pressed, here or on the full-screen alert. The rest happens in JS (CallActionService, or the next app start). */
  fun act(context: Context, id: String, action: String) {
    val spec = activeSpec(context, id)
    CallBuzz.stop(context)
    active(context).edit().remove(id).apply()
    alarms(context).cancel(broadcast(context, ACTION_EXPIRE, id))
    notifications(context).cancel(tag(id), NOTE_ID)
    CallActivity.close(id)
    if (spec == null) return
    val item = JSONObject().put("id", id).put("action", action).put("data", spec.optString("data", "")).put("at", System.currentTimeMillis())
    synchronized(this) {
      inbox(context).edit().putString("$id|$action|${System.nanoTime()}", item.toString()).commit()
    }
  }

  /** Every pressed button not yet handled in JS, oldest first. Taking them clears them. */
  fun takeActions(context: Context): String {
    synchronized(this) {
      val all = inbox(context).all
      inbox(context).edit().clear().commit()
      val items = all.values.mapNotNull { runCatching { JSONObject(it as String) }.getOrNull() }.sortedBy { it.optLong("at") }
      return JSONArray(items).toString()
    }
  }
}
