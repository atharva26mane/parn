package expo.modules.parnalarm

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import org.json.JSONObject
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** JS side: src/reminders/alarm.ts. */
class ParnAlarmModule : Module() {
  private val context: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("ParnAlarm")

    Function("schedule") { id: String, atMs: Double, daily: Boolean ->
      Buzz.schedule(context, id, atMs.toLong(), daily)
    }

    Function("cancelPrefix") { prefix: String ->
      Buzz.cancelPrefix(context, prefix)
    }

    Function("scheduledIds") {
      Buzz.ids(context)
    }

    // Call-like alerts (Call.kt). `spec` is JSON: words, colours, stop time and the data the buttons need.
    Function("scheduleCall") { id: String, atMs: Double, daily: Boolean, spec: String ->
      Call.schedule(context, id, atMs.toLong(), daily, spec)
    }

    Function("cancelCall") { id: String ->
      Call.cancel(context, id)
    }

    Function("cancelCallPrefix") { prefix: String ->
      Call.cancelPrefix(context, prefix)
    }

    Function("scheduledCalls") {
      Call.list(context)
    }

    Function("takeCallActions") {
      Call.takeActions(context)
    }

    Function("setupCallChannels") { spec: String ->
      Call.ensureChannels(context, JSONObject(spec))
    }

    Function("canFullScreen") {
      Call.canFullScreen(context)
    }

    /** Android 14 and later: the page where the user allows full-screen alerts for Parn. Older: Parn's notification settings. */
    Function("openFullScreenSettings") {
      val intent = if (Build.VERSION.SDK_INT >= 34) {
        Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + context.packageName))
      } else {
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
      }
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }
  }
}
