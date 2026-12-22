package expo.modules.parnalarm

import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

/**
 * Daily alerts keep their local hour and minute ("09:00"), so a clock change, a time-zone change or daylight saving
 * does not move them: 9:00 stays 9:00 (like Daily Log Next's ReminderCore.retime). Adding 24 hours would drift.
 */
object Daily {
  /** "HH:mm" of a moment, in the phone's time zone. */
  fun hmOf(atMs: Long, tz: TimeZone = TimeZone.getDefault()): String {
    val c = Calendar.getInstance(tz)
    c.timeInMillis = atMs
    return String.format(Locale.US, "%02d:%02d", c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE))
  }

  /** Minutes after midnight from "HH:mm", or -1 when it is not a time. */
  fun minutes(hm: String?): Int {
    if (hm == null) return -1
    val parts = hm.split(":")
    if (parts.size != 2) return -1
    val h = parts[0].toIntOrNull() ?: return -1
    val m = parts[1].toIntOrNull() ?: return -1
    if (h !in 0..23 || m !in 0..59) return -1
    return h * 60 + m
  }

  /** The first moment at the local time `hm` that is later than `after`. 0 when `hm` is not a time. */
  fun next(hm: String?, after: Long, tz: TimeZone = TimeZone.getDefault()): Long {
    val mins = minutes(hm)
    if (mins < 0) return 0L
    val c = Calendar.getInstance(tz)
    c.timeInMillis = after
    c.set(Calendar.HOUR_OF_DAY, mins / 60)
    c.set(Calendar.MINUTE, mins % 60)
    c.set(Calendar.SECOND, 0)
    c.set(Calendar.MILLISECOND, 0)
    var guard = 0
    while (c.timeInMillis <= after && guard < 3) {
      c.add(Calendar.DAY_OF_MONTH, 1)
      guard++
    }
    return c.timeInMillis
  }
}
