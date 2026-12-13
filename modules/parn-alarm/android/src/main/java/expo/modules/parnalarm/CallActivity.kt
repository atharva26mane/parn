package expo.modules.parnalarm

import android.app.Activity
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.VibratorManager
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject
import java.lang.ref.WeakReference

/**
 * The full-screen, call-like alert. Shows over the lock screen and turns the screen on. Vibrates as an alarm
 * (which Android allows on silent) without stopping, until a button is pressed or the time runs out.
 * No sound. Colours and words come from the app (the user's theme and language).
 */
class CallActivity : Activity() {
  private var alertId: String? = null
  private val handler = Handler(Looper.getMainLooper())
  private var vibrating = false

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setShowWhenLocked(true)
    setTurnScreenOn(true)
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    open(intent?.getStringExtra(Call.EXTRA_ID))
  }

  override fun onNewIntent(intent: android.content.Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    stopVibrating()
    handler.removeCallbacksAndMessages(null)
    open(intent.getStringExtra(Call.EXTRA_ID))
  }

  private fun open(id: String?) {
    val spec = id?.let { Call.activeSpec(applicationContext, it) }
    if (id == null || spec == null) { finish(); return }
    alertId = id
    current = WeakReference(this)
    setContentView(layout(spec))
    startVibrating()
    val stopMs = spec.optLong("stopMs", 120_000L)
    if (stopMs > 0) handler.postDelayed({ Call.expire(applicationContext, id) }, stopMs)
  }

  private fun dp(v: Int): Int = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

  private fun layout(spec: JSONObject): View {
    val c = Call.colors(this, spec)
    val bg = Call.color(c, "bg", Color.BLACK)
    val text = Call.color(c, "text", Color.WHITE)
    val text2 = Call.color(c, "text2", Color.LTGRAY)
    val accent = Call.color(c, "accent", Color.WHITE)
    val onAccent = Call.color(c, "onAccent", Color.BLACK)
    val line = Call.color(c, "line", Color.GRAY)
    window.statusBarColor = bg
    window.navigationBarColor = bg

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setBackgroundColor(bg)
      setPadding(dp(24), dp(48), dp(24), dp(32))
    }
    val top = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
    }
    top.addView(TextView(this).apply {
      setText(spec.optString("title"))
      setTextColor(text2)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      gravity = Gravity.CENTER
    })
    top.addView(TextView(this).apply {
      setText(spec.optString("body"))
      setTextColor(text)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 32f)
      typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
      gravity = Gravity.CENTER
      setPadding(0, dp(16), 0, 0)
    }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
    root.addView(top, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))

    fun button(label: String, primary: Boolean, action: String): Button = Button(this).apply {
      setText(label)
      isAllCaps = false
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f)
      setTextColor(if (primary) onAccent else text)
      minHeight = dp(72)
      stateListAnimator = null
      background = GradientDrawable().apply {
        cornerRadius = dp(36).toFloat()
        if (primary) setColor(accent) else { setColor(Color.TRANSPARENT); setStroke(dp(2), line) }
      }
      contentDescription = label
      setOnClickListener { v ->
        v.performHapticFeedback(if (primary) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.VIRTUAL_KEY)
        press(action)
      }
    }
    root.addView(button(spec.optString("done", "Done"), true, Call.ACTION_DONE), LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(72)))
    root.addView(View(this), LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(16)))
    root.addView(button(spec.optString("snooze", "Snooze"), false, Call.ACTION_SNOOZE), LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(72)))
    return root
  }

  private fun press(action: String) {
    val id = alertId ?: return
    stopVibrating()
    Call.act(applicationContext, id, action)
    CallActionService.start(applicationContext)
    finish()
  }

  private fun startVibrating() {
    val vibrator = (getSystemService(VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
    if (!vibrator.hasVibrator()) return
    val effect = VibrationEffect.createWaveform(Call.PATTERN, 1)
    runCatching {
      vibrator.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
      vibrating = true
    }
  }

  private fun stopVibrating() {
    if (!vibrating) return
    runCatching { (getSystemService(VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator.cancel() }
    vibrating = false
  }

  @Deprecated("Back leaves the alert in the notification list, quiet.")
  override fun onBackPressed() {
    alertId?.let { Call.expire(applicationContext, it) } ?: finish()
  }

  override fun onDestroy() {
    stopVibrating()
    handler.removeCallbacksAndMessages(null)
    if (current?.get() === this) current = null
    super.onDestroy()
  }

  companion object {
    private var current: WeakReference<CallActivity>? = null

    /** Closes the alert on screen if it is this one (a button was pressed elsewhere, or its time ran out). */
    fun close(id: String) {
      Handler(Looper.getMainLooper()).post {
        val a = current?.get() ?: return@post
        if (a.alertId == id) { a.stopVibrating(); a.finish() }
      }
    }
  }
}
