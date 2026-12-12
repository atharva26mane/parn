package expo.modules.parnalarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper

/** Runs when a reminder's quiet alarm goes off. Keeps the app alive until the vibration has played. */
class BuzzReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Buzz.ACTION) return
    val id = intent.getStringExtra(Buzz.EXTRA_ID) ?: return
    val app = context.applicationContext
    Buzz.fired(app, id)
    if (!Buzz.shouldBuzz(app)) return
    val pending = goAsync()
    try {
      Buzz.vibrate(app)
    } catch (e: Exception) {
      pending.finish()
      return
    }
    Handler(Looper.getMainLooper()).postDelayed({ pending.finish() }, Buzz.PATTERN_MS + 200)
  }
}
