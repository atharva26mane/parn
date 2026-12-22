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

/** JS side: src/reminders/alarm.ts, call.ts and health.ts, and modules/parn-alarm/index.ts (tests, widget tick). */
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

    /**
     * Settings, "Try a call-like alert": shows one now, full screen, with the words, colours and length in `spec`
     * (the same JSON as scheduleCall; its data should be {"kind":"test"} so a press logs nothing). Returns its id.
     */
    Function("testCall") { spec: String ->
      Call.test(context, spec)
    }

    /** Settings, "Test the silent buzz": vibrates once now, the way a reminder does on silent. */
    Function("testBuzz") {
      Buzz.vibrate(context)
    }

    /** Home screen widgets: a 15-minute refresh while a widget that shows the time is on the home screen (WidgetTick). */
    Function("startWidgetTick") {
      WidgetTick.start(context)
    }

    Function("stopWidgetTick") {
      WidgetTick.stop(context)
    }

    /**
     * Reminder health check (Daily Log Next PR 24): whether the battery saver may put Parn to sleep, Android's standby
     * bucket (45 = restricted) and the phone maker. No exact-alarm check: Parn uses inexact alarms on purpose. JSON.
     */
    Function("phoneStatus") {
      val out = JSONObject()
      try {
        val act = context.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager
        out.put("restricted", if (Build.VERSION.SDK_INT >= 28) act.isBackgroundRestricted else false)
        val usage = context.getSystemService(Context.USAGE_STATS_SERVICE) as? android.app.usage.UsageStatsManager
        out.put("bucket", if (Build.VERSION.SDK_INT >= 28) (usage?.appStandbyBucket ?: 0) else 0)
        val power = context.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager
        out.put("unrestricted", power.isIgnoringBatteryOptimizations(context.packageName))
      } catch (e: Exception) {
        out.put("error", true)
      }
      out.put("maker", Build.MANUFACTURER.lowercase())
      out.put("sdk", Build.VERSION.SDK_INT)
      out.toString()
    }

    /** Parn's App info page, where Battery is set to Unrestricted. */
    Function("openAppInfo") {
      val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + context.packageName))
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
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
