package expo.modules.parnalarm

import android.content.Context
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
  }
}
