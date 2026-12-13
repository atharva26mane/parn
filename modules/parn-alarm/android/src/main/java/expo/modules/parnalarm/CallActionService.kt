package expo.modules.parnalarm

import android.content.Context
import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/**
 * Runs the JS task "ParnCallAction" (registered in index.ts) without opening the app. It reads the saved presses
 * (Call.takeActions) and logs the water, moves the bottle step or marks the to-do done. If this cannot start,
 * the presses wait and the app handles them the next time it opens.
 */
class CallActionService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig =
    HeadlessJsTaskConfig(TASK, Arguments.createMap(), 30_000, true)

  companion object {
    const val TASK = "ParnCallAction"

    fun start(context: Context) {
      runCatching {
        HeadlessJsTaskService.acquireWakeLockNow(context)
        context.startService(Intent(context, CallActionService::class.java))
      }
    }
  }
}
