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
import android.media.AudioManager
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
 * - Phone locked or screen off, and full-screen alerts allowed: a full-screen alert over the lock screen (CallActivity),
 *   which vibrates without stopping until a button is pressed or `stopMs` runs out.
 * - Otherwise (phone in use, or full-screen alerts not allowed): a heads-up notification that keeps vibrating
 *   (an insistent notification) until it is opened or `stopMs` runs out. On silent, Android skips a notification's
 *   vibration, so we also vibrate once as an alarm (Buzz).
 * When the time runs out the alert stays in the notification list as a quiet notification, buttons and all.
 * No sound in any case.
 */
object Call {
  private const val PREFS = "parn_call_v1"
  private const val ACTIVE = "parn_call_active_v1"
  private const val INBOX = "parn_call_inbox_v1"
  const val ACTION_FIRE = "expo.modules.parnalarm.CALL_FIRE"
  const val ACTION_EXPIRE = "expo.modules.parnalarm.CALL_EXPIRE"
  const val ACTION_DONE = "done"
  const val ACTION_SNOOZE = "snooze"
  const val EXTRA_ID = "id"
  const val EXTRA_ACTION = "action"
  private const val CH_LOUD = "parn-call-v1"
  private const val CH_FULL = "parn-call-full-v1"
  private const val CH_QUIET = "parn-call-quiet-v1"
  private const val DAY_MS = 24L * 60 * 60 * 1000
  /** On for 0.8 s, off for 0.6 s, again and again. */
  val PATTERN = longArrayOf(0, 800, 600)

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
    JSONObject(spec) // throws on bad JSON before anything is saved
    alarms(context).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMs, broadcast(context, ACTION_FIRE, id))
    val saved = JSONObject().put("at", atMs).put("daily", daily).put("spec", spec)
    prefs(context).edit().putString(id, saved.toString()).apply()
  }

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
      val saved = runCatching { JSONObject(raw as String) }.getOrNull() ?: continue
      var at = saved.optLong("at")
      val daily = saved.optBoolean("daily")
      if (at <= now) {
        if (!daily) { prefs(context).edit().remove(id).apply(); continue }
        while (at <= now) at += DAY_MS
      }
      schedule(context, id, at, daily, saved.getString("spec"))
    }
  }

  /** An alarm went off: a daily alert is set again for tomorrow, any other is forgotten. Returns its words and data. */
  fun fired(context: Context, id: String): JSONObject? {
    val raw = prefs(context).getString(id, null) ?: return null
    val saved = runCatching { JSONObject(raw) }.getOrNull() ?: return null
    val spec = runCatching { JSONObject(saved.getString("spec")) }.getOrNull() ?: return null
    if (saved.optBoolean("daily")) {
      var next = saved.optLong("at") + DAY_MS
      val now = System.currentTimeMillis()
      while (next <= now) next += DAY_MS
      schedule(context, id, next, true, saved.getString("spec"))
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

  private fun silent(context: Context): Boolean =
    (context.getSystemService(Context.AUDIO_SERVICE) as AudioManager).ringerMode == AudioManager.RINGER_MODE_SILENT

  /** The phone is locked or its screen is off: the only time Android opens a full-screen alert instead of a banner. */
  private fun notInUse(context: Context): Boolean {
    val power = context.getSystemService(Context.POWER_SERVICE) as PowerManager
    val keyguard = context.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    return !power.isInteractive || keyguard.isKeyguardLocked
  }

  fun ensureChannels(context: Context, spec: JSONObject) {
    val names = spec.optJSONObject("channels")
    val nm = notifications(context)
    val loud = NotificationChannel(CH_LOUD, names?.optString("loud") ?: "Call-like alerts", NotificationManager.IMPORTANCE_HIGH).apply {
      setSound(null, null)
      enableVibration(true)
      vibrationPattern = PATTERN
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    // The full-screen alert vibrates by itself, so its channel does not.
    val full = NotificationChannel(CH_FULL, names?.optString("full") ?: "Full-screen alerts", NotificationManager.IMPORTANCE_HIGH).apply {
      setSound(null, null)
      enableVibration(false)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    val quiet = NotificationChannel(CH_QUIET, names?.optString("quiet") ?: "Quiet alerts", NotificationManager.IMPORTANCE_DEFAULT).apply {
      setSound(null, null)
      enableVibration(false)
    }
    nm.createNotificationChannels(listOf(loud, full, quiet))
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
      .setCategory(Notification.CATEGORY_REMINDER)
      .setColor(color(c, "accent", Color.DKGRAY))
      .setVisibility(Notification.VISIBILITY_PUBLIC)
      .setAutoCancel(false)
      .setContentIntent(screenIntent(context, id))
      .addAction(Notification.Action.Builder(null, spec.optString("done", "Done"), actionIntent(context, ACTION_DONE, id)).build())
      .addAction(Notification.Action.Builder(null, spec.optString("snooze", "Snooze"), actionIntent(context, ACTION_SNOOZE, id)).build())
  }

  /** Shows the alert that just went off. */
  fun show(context: Context, id: String, spec: JSONObject) {
    ensureChannels(context, spec)
    active(context).edit().putString(id, spec.toString()).apply()
    if (doNotDisturb(context)) {
      postQuiet(context, id, spec)
      return
    }
    val stopMs = spec.optLong("stopMs", 120_000L)
    if (notInUse(context) && canFullScreen(context)) {
      val note = builder(context, id, spec, CH_FULL)
        .setFullScreenIntent(screenIntent(context, id), true)
        .setOngoing(true)
        .build()
      // Android opens CallActivity over the lock screen from the full-screen intent.
      notifications(context).notify(tag(id), NOTE_ID, note)
    } else {
      val b = builder(context, id, spec, CH_LOUD)
      if (stopMs > 0) b.setTimeoutAfter(stopMs)
      val note = b.build()
      note.flags = note.flags or Notification.FLAG_INSISTENT
      notifications(context).notify(tag(id), NOTE_ID, note)
      if (silent(context)) runCatching { Buzz.vibrate(context) }
    }
    if (stopMs > 0) alarms(context).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + stopMs, broadcast(context, ACTION_EXPIRE, id))
  }

  fun postQuiet(context: Context, id: String, spec: JSONObject) {
    ensureChannels(context, spec)
    notifications(context).notify(tag(id), NOTE_ID, builder(context, id, spec, CH_QUIET).build())
  }

  /** Time ran out and nobody pressed a button: stop the noise, keep a quiet copy in the notification list. */
  fun expire(context: Context, id: String) {
    val raw = active(context).getString(id, null) ?: return
    val spec = runCatching { JSONObject(raw) }.getOrNull() ?: return
    CallActivity.close(id)
    postQuiet(context, id, spec)
  }

  fun activeSpec(context: Context, id: String): JSONObject? =
    active(context).getString(id, null)?.let { runCatching { JSONObject(it) }.getOrNull() }

  /** A button was pressed, here or on the full-screen alert. The rest happens in JS (CallActionService, or the next app start). */
  fun act(context: Context, id: String, action: String) {
    val spec = activeSpec(context, id)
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
