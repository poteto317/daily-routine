package io.github.poteto317.dailyroutine

import android.app.Application
import io.github.poteto317.dailyroutine.core.Profile
import io.github.poteto317.dailyroutine.core.japan
import io.github.poteto317.dailyroutine.logs.migrateDateKeys
import io.github.poteto317.dailyroutine.notifications.cancelNotifications
import io.github.poteto317.dailyroutine.notifications.scheduleNotifications
import io.github.poteto317.dailyroutine.routine.rollDay
import io.github.poteto317.dailyroutine.shell.DeviceEvents
import io.github.poteto317.dailyroutine.timers.readPomodoro
import io.github.poteto317.dailyroutine.timers.tickTimers
import java.time.LocalDate
import java.time.LocalDateTime
import org.json.JSONObject

internal fun advanceDay(data: JSONObject, local: JSONObject, now: LocalDateTime) {
    rollDay(data, now.toLocalDate())
    tickTimers(data, local, now)
}

internal fun prepareDownload(data: JSONObject, today: LocalDate) {
    migrateDateKeys(data)
    rollDay(data, today)
}

internal class Device(private val app: Application) : DeviceEvents {
    override fun timerDue(local: JSONObject) = readPomodoro(local)?.due
    override fun tick(data: JSONObject, local: JSONObject, now: LocalDateTime) = advanceDay(data, local, now)
    override fun restore(data: JSONObject) = prepareDownload(data, LocalDate.now(japan))
    override fun changed(uid: String, profile: Profile) = scheduleNotifications(app, uid, profile)
    override fun signedOut() = cancelNotifications(app)
}
