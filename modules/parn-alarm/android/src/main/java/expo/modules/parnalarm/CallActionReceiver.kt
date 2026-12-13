package expo.modules.parnalarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Drank it / Done or Snooze on a call-like alert's notification. Saves the press, then lets JS handle it. */
class CallActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getStringExtra(Call.EXTRA_ID) ?: return
    val action = intent.getStringExtra(Call.EXTRA_ACTION) ?: return
    val app = context.applicationContext
    Call.act(app, id, action)
    CallActionService.start(app)
  }
}
