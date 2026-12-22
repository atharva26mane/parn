package expo.modules.parnalarm

import android.app.Activity
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import org.json.JSONObject
import java.lang.ref.WeakReference

/**
 * The full-screen, call-like alert (laid out like Daily Log Next's CallAlertActivity). Shows over the lock screen and
 * turns the screen on. The phone buzzes as an alarm (CallBuzz, started when the alert went off) until the chosen
 * length runs out, a button is pressed, you tap anywhere here or press volume up or down. Tapping or a volume key
 * stops only the buzz: the alert stays until you pick a button. When the time runs out the screen stays too.
 * No sound. Colours and words come from the app (the user's theme and language).
 */
class CallActivity : Activity() {
  private var alertId: String? = null
  private val handler = Handler(Looper.getMainLooper())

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
    handler.removeCallbacksAndMessages(null)
    open(intent.getStringExtra(Call.EXTRA_ID))
  }

  private fun open(id: String?) {
    val spec = id?.let { Call.activeSpec(applicationContext, it) }
    if (id == null || spec == null) { finish(); return }
    alertId = id
    current = WeakReference(this)
    setContentView(layout(spec))
    // On time the buzz stops by itself; this also leaves a quiet copy in the notification list. The screen stays.
    val stopMs = spec.optLong("stopMs", 120_000L)
    if (stopMs > 0) handler.postDelayed({ Call.expire(applicationContext, id) }, stopMs)
  }

  private fun dp(v: Int): Int = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

  private fun text(value: String, sp: Float, color: Int, bold: Boolean): TextView = TextView(this).apply {
    setText(value)
    setTextColor(color)
    setTextSize(TypedValue.COMPLEX_UNIT_SP, sp)
    gravity = Gravity.CENTER
    if (bold) typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
  }

  private fun layout(spec: JSONObject): View {
    val c = Call.colors(this, spec)
    val bg = Call.color(c, "bg", Color.BLACK)
    val textColor = Call.color(c, "text", Color.WHITE)
    val text2 = Call.color(c, "text2", Color.LTGRAY)
    val accent = Call.color(c, "accent", Color.WHITE)
    val onAccent = Call.color(c, "onAccent", Color.BLACK)
    val line = Call.color(c, "line", Color.GRAY)
    window.statusBarColor = bg
    window.navigationBarColor = bg

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      setBackgroundColor(bg)
      setPadding(dp(28), dp(96), dp(28), dp(48))
    }
    // A small line on top ("Parn · water"), then the title big and bold, then the words. Scrolls with a big font size.
    val words = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
    }
    val kicker = spec.optString("kicker", "")
    if (kicker.isNotEmpty()) words.addView(text(kicker, 14f, text2, false), wide())
    val title = text(spec.optString("title"), 30f, textColor, true)
    if (kicker.isNotEmpty()) title.setPadding(0, dp(12), 0, 0)
    words.addView(title, wide())
    val body = spec.optString("body")
    if (body.isNotEmpty()) {
      val bodyView = text(body, 20f, textColor, false)
      bodyView.setPadding(0, dp(16), 0, 0)
      words.addView(bodyView, wide())
    }
    val scroll = ScrollView(this)
    scroll.addView(words, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
    root.addView(scroll, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))

    fun button(label: String, primary: Boolean, action: String): Button = Button(this).apply {
      setText(label)
      isAllCaps = false
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
      typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
      setTextColor(if (primary) onAccent else textColor)
      minHeight = dp(64)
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
    val snoozeParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(64))
    snoozeParams.topMargin = dp(14)
    root.addView(button(spec.optString("snooze", "Snooze"), false, Call.ACTION_SNOOZE), snoozeParams)
    return root
  }

  private fun wide() = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)

  private fun press(action: String) {
    val id = alertId ?: return
    Call.act(applicationContext, id, action)
    CallActionService.start(applicationContext)
    finish()
  }

  /** A tap anywhere stops the buzz; the alert stays until you pick a button. */
  override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
    if (ev.actionMasked == MotionEvent.ACTION_DOWN) CallBuzz.stop(applicationContext)
    return super.dispatchTouchEvent(ev)
  }

  /** Volume up or down, like an incoming call: the buzz stops, the alert stays with its buttons. */
  override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
    if (CallBuzz.isVolumeKey(keyCode)) {
      CallBuzz.stop(applicationContext)
      return true
    }
    return super.onKeyDown(keyCode, event)
  }

  override fun onKeyUp(keyCode: Int, event: KeyEvent): Boolean {
    if (CallBuzz.isVolumeKey(keyCode)) return true
    return super.onKeyUp(keyCode, event)
  }

  @Deprecated("Back leaves the alert in the notification list, quiet.")
  override fun onBackPressed() {
    val id = alertId
    if (id != null) Call.leave(applicationContext, id) else finish()
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    if (current?.get() === this) current = null
    super.onDestroy()
  }

  companion object {
    private var current: WeakReference<CallActivity>? = null

    /** Is the alert screen showing this alert right now? */
    fun isShowing(id: String): Boolean {
      val a = current?.get() ?: return false
      return a.alertId == id && !a.isFinishing
    }

    /** Closes the alert on screen if it is this one (a button was pressed elsewhere, or Back). */
    fun close(id: String) {
      Handler(Looper.getMainLooper()).post {
        val a = current?.get() ?: return@post
        if (a.alertId == id) a.finish()
      }
    }
  }
}
