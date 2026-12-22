package expo.modules.parnalarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioAttributes
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.view.KeyEvent

/**
 * The buzz of a call-like alert (copied from Daily Log Next's CallAlert.java): vibration only, never a sound. It
 * vibrates as an alarm, so it also works when the ringer is on silent, on the full-screen alert and on the banner
 * shown while the phone is in use. It stops by itself after the chosen length (30 s, 1 min, 2 min), when you tap the
 * alert screen, when a button is pressed, when the banner is swiped away, or, like an incoming call, when you press
 * volume up or down: on the alert screen, inside Parn (MainActivity, plugins/withParnVolumeKeys.js) and in other apps
 * (a volume-changed receiver while it buzzes). The alert itself stays. Do not disturb is checked before (Call.show).
 */
object CallBuzz {
  private const val PREFS = "parn_call_buzz_v1"
  private const val KEY_UNTIL = "until"
  private const val KEY_ID = "id"
  private const val VOLUME_CHANGED = "android.media.VOLUME_CHANGED_ACTION"
  /** A saved "until tapped" buzz counts as over after 30 minutes (the phone may have stopped it meanwhile). */
  private const val MAX_SAVED_MS = 30L * 60 * 1000
  const val ON_MS = 1000L
  const val OFF_MS = 600L

  /** When the buzz ends by itself (Long.MAX_VALUE: until tapped). 0 when it is not buzzing in this copy of the app. */
  @Volatile private var until = 0L
  private var buzzingId: String? = null
  private var buzzing: Vibrator? = null
  private var volume: BroadcastReceiver? = null

  private fun prefs(c: Context) = c.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  /** The app's own vibrator: the same one wherever the buzz is started or stopped (an activity has a different one). */
  fun vibrator(c: Context): Vibrator? = runCatching {
    (c.applicationContext.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
  }.getOrNull()

  /** 1 s on, 0.6 s off, filling the length. 0 (until tapped) repeats from the start. */
  fun pattern(stopMs: Long): LongArray {
    if (stopMs <= 0) return longArrayOf(0, ON_MS, OFF_MS)
    val beats = maxOf(1, Math.round(stopMs.toDouble() / (ON_MS + OFF_MS)).toInt())
    val p = LongArray(1 + beats * 2)
    for (k in 0 until beats) {
      p[1 + k * 2] = ON_MS
      p[2 + k * 2] = OFF_MS
    }
    return p
  }

  /** -1 plays the pattern once (a set length), 0 repeats it until stopped. */
  fun repeat(stopMs: Long): Int = if (stopMs <= 0) 0 else -1

  fun isVolumeKey(code: Int): Boolean = code == KeyEvent.KEYCODE_VOLUME_UP || code == KeyEvent.KEYCODE_VOLUME_DOWN

  /** Is a call-like alert buzzing right now, in this copy of the app? */
  fun isOn(): Boolean = System.currentTimeMillis() < until

  /** Also when an earlier copy of the app started it (the phone closed the app meanwhile). */
  fun isOn(c: Context): Boolean {
    if (isOn()) return true
    return runCatching { System.currentTimeMillis() < prefs(c).getLong(KEY_UNTIL, 0L) }.getOrDefault(false)
  }

  private fun vibrate(v: Vibrator, effect: VibrationEffect) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      v.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
    } else {
      val attrs = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
      @Suppress("DEPRECATION")
      v.vibrate(effect, attrs)
    }
  }

  /** Starts the buzz of alert `id` for `stopMs` (0: until tapped). A newer alert replaces the one buzzing. */
  fun start(c: Context, id: String, stopMs: Long) {
    val app = c.applicationContext
    val v = vibrator(app) ?: return
    if (!v.hasVibrator()) return
    runCatching {
      v.cancel()
      vibrate(v, VibrationEffect.createWaveform(pattern(stopMs), repeat(stopMs)))
      val now = System.currentTimeMillis()
      until = if (stopMs <= 0) Long.MAX_VALUE else now + stopMs
      buzzingId = id
      buzzing = v
      // Saved too: the phone may close the app while it buzzes, and the press then runs in a new copy of the app.
      prefs(app).edit().putLong(KEY_UNTIL, minOf(until, now + MAX_SAVED_MS)).putString(KEY_ID, id).apply()
      listen(app)
    }
  }

  /** Stops the buzz, whichever alert started it. */
  fun stop(c: Context) {
    val app = c.applicationContext
    val saved = runCatching { System.currentTimeMillis() < prefs(app).getLong(KEY_UNTIL, 0L) }.getOrDefault(false)
    val here = isOn()
    until = 0L
    buzzingId = null
    runCatching { buzzing?.cancel() }
    buzzing = null
    runCatching { vibrator(app)?.cancel() }
    // Started by an earlier copy of the app: cancel() cannot reach that buzz. A new alarm vibration always replaces
    // the one going on, so start a near-silent one and stop it.
    if (saved || here) takeOver(app)
    runCatching { prefs(app).edit().remove(KEY_UNTIL).remove(KEY_ID).apply() }
    unlisten(app)
  }

  /** Stops the buzz only if alert `id` started it (another alert may be buzzing now). */
  fun stopFor(c: Context, id: String) {
    val current = buzzingId ?: runCatching { prefs(c).getString(KEY_ID, null) }.getOrNull()
    if (current == null || current == id) stop(c)
  }

  private fun takeOver(c: Context) {
    runCatching {
      val v = vibrator(c) ?: return
      if (!v.hasVibrator()) return
      vibrate(v, VibrationEffect.createWaveform(longArrayOf(0, 1, 1000), 0))
      v.cancel()
    }
  }

  /**
   * Volume up or down while a call-like alert buzzes and Parn is open (MainActivity.dispatchKeyEvent, added by
   * plugins/withParnVolumeKeys.js): the buzz stops and the key is used up. Returns false for every other key.
   */
  @JvmStatic
  fun onKey(c: Context, event: KeyEvent): Boolean {
    if (!isVolumeKey(event.keyCode) || !isOn(c)) return false
    if (event.action == KeyEvent.ACTION_DOWN) stop(c)
    return true
  }

  /** While it buzzes with the phone unlocked in another app, a volume press there still stops it. */
  @Synchronized
  private fun listen(app: Context) {
    if (volume != null) return
    val receiver = object : BroadcastReceiver() {
      override fun onReceive(context: Context, intent: Intent) {
        if (isOn()) stop(context) else unlisten(context.applicationContext)
      }
    }
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        app.registerReceiver(receiver, IntentFilter(VOLUME_CHANGED), Context.RECEIVER_EXPORTED)
      } else {
        app.registerReceiver(receiver, IntentFilter(VOLUME_CHANGED))
      }
      volume = receiver
    } catch (e: Exception) {
      volume = null
    }
  }

  @Synchronized
  private fun unlisten(app: Context) {
    val receiver = volume ?: return
    runCatching { app.unregisterReceiver(receiver) }
    volume = null
  }
}
