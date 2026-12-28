package io.github.poteto317.dailyroutine.notifications

import android.Manifest
import android.app.AlarmManager
import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import io.github.poteto317.dailyroutine.timers.millis
import java.time.LocalDateTime
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowAlarmManager

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class DeviceTest {
    private val context: Application get() = RuntimeEnvironment.getApplication()
    private val alarms get() = shadowOf(context.getSystemService(AlarmManager::class.java)!!)
    private val notifications get() = shadowOf(context.getSystemService(NotificationManager::class.java)!!)
    private val start = LocalDateTime.parse("2026-12-28T08:00:00").millis()
    private val plan = AlarmPlan(listOf(Rule("a", "個人の予定", 1, 480, 5)), null, true)
    private var owner: String? = "a"
    private fun device() = NotificationDevice(context) { owner }

    @Before fun grantNotifications() {
        shadowOf(context).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        notifications.setNotificationsEnabled(true)
        ShadowAlarmManager.setCanScheduleExactAlarms(true)
    }

    @Test fun oneAlarmIsKeptAcrossUnrelatedEditsAndRecreatedAfterBoot() {
        val first = device()
        first.refresh("a", plan, start)
        val alarm = alarms.scheduledAlarms.single()
        assertEquals(start + 300_000, alarm.triggerAtMs)
        assertEquals(ShadowAlarmManager.WINDOW_EXACT, alarm.windowLengthMs)
        first.refresh("a", plan, start + 1)
        assertSame(alarm, alarms.scheduledAlarms.single())
        context.getSystemService(AlarmManager::class.java)!!.cancelAll()
        assertTrue(alarms.scheduledAlarms.isEmpty())
        device().restore(start + 2)
        assertEquals(start + 300_000, alarms.scheduledAlarms.single().triggerAtMs)
        device().restore(start + 300_000)
        val delivery = notifications.allNotifications.single()
        assertEquals(Notification.VISIBILITY_PRIVATE, delivery.visibility)
        assertTrue(delivery.extras.getCharSequence(Notification.EXTRA_TEXT).toString().contains("個人の予定"))
        val logs = device().logs("a")
        assertTrue(logs.isNotEmpty())
        assertTrue(logs.none { "個人の予定" in it })
        device().restore(start + 300_001)
        assertEquals(logs, device().logs("a"))
        assertEquals(start + 300_000 + 7 * 86_400_000L, alarms.scheduledAlarms.single().triggerAtMs)
    }

    @Test fun noDispatchToOtherAccountsAndSignOutRemovesAllReminders() {
        val engine = device()
        engine.refresh("a", plan, start)
        owner = "b"
        engine.restore(start + 300_000)
        assertEquals(0, notifications.size())
        assertTrue(alarms.scheduledAlarms.isEmpty())
        assertFalse(engine.postTest("a", start + 300_001))
        engine.refresh("b", plan, start + 300_003)
        assertTrue(engine.postTest("b", start + 300_005))
        assertEquals(1, notifications.size())
        owner = null
        engine.clear()
        assertTrue(alarms.scheduledAlarms.isEmpty())
        assertEquals(0, notifications.size())
        engine.restore(start + 300_006)
        assertTrue(alarms.scheduledAlarms.isEmpty())
    }

    @Test fun permissionDenialAndInexactFallbackAreRecoverable() {
        val engine = device()
        ShadowAlarmManager.setCanScheduleExactAlarms(false)
        shadowOf(context).denyPermissions(Manifest.permission.POST_NOTIFICATIONS)
        engine.refresh("a", plan, start)
        assertTrue(alarms.scheduledAlarms.isEmpty())
        assertFalse(engine.postTest("a", start))
        shadowOf(context).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        engine.refresh("a", plan, start + 1)
        assertNotEquals(ShadowAlarmManager.WINDOW_EXACT, alarms.scheduledAlarms.single().windowLengthMs)
        assertTrue(engine.postTest("a", start))
        notifications.setNotificationsEnabled(false)
        engine.restore(start + 2)
        assertTrue(alarms.scheduledAlarms.isEmpty())
    }

    @Test fun unconfirmedServerSwitchesNeverRearmRoutinesButTheTimerStaysLocal() {
        val engine = device()
        val withTimer = plan.copy(timer = TimerSignal("focus",
            io.github.poteto317.dailyroutine.timers.Phase.FOCUS, start + 600_000))
        engine.refresh("a", withTimer, start)
        assertEquals(start + 300_000, alarms.scheduledAlarms.single().triggerAtMs)
        for (route in listOf(Route.SUBSCRIBING, Route.FCM, Route.UNSUBSCRIBING)) {
            engine.saveRoute("a", route)
            device().refresh("a", withTimer, start + 1)
            assertEquals(start + 600_000, alarms.scheduledAlarms.single().triggerAtMs)
        }
        engine.saveRoute("a", Route.LOCAL)
        engine.refresh("a", withTimer, start + 2)
        assertEquals(start + 300_000, alarms.scheduledAlarms.single().triggerAtMs)
    }

    @Test fun manualTestsKeepTheLastTwentyLogsAndClearIndependentlyOfTimers() {
        val engine = device()
        engine.refresh("a", plan, start)
        repeat(22) { assertTrue(engine.postTest("a", start + it * 1_000)) }
        assertEquals(20, engine.logs("a").size)
        assertTrue(engine.logs("b").isEmpty())
        engine.clearLogs("a")
        assertTrue(engine.logs("a").isEmpty())
        assertEquals(1, alarms.scheduledAlarms.size)
    }
}
