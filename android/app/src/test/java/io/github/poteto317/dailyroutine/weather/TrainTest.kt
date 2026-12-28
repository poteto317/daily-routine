package io.github.poteto317.dailyroutine.weather

import io.github.poteto317.dailyroutine.core.*
import org.junit.Assert.*
import org.junit.Test

class TrainTest {
    @Test fun allElevenLinesUseWebIdsAndDisablingRetainsChoices() {
        val data = emptyPayload()
        data.enableTrainDelay(true)
        railLines.forEach { data.monitorLine(it.id) }
        val train = data.obj("settings").obj("trainDelay")
        assertEquals(
            listOf("yamanote", "chuo", "sobu", "keihin-tohoku", "shonan-shinjuku", "ginza",
                "marunouchi", "hibiya", "tozai", "den-en-toshi", "toyoko"),
            train.objects("monitoredLines").map { it.getString("lineId") },
        )
        assertTrue(train.getBoolean("enabled"))
        assertEquals("東京メトロ", train.objects("monitoredLines")[5].getString("company"))
        assertEquals("丸ノ内線", train.objects("monitoredLines")[6].getString("lineName"))
        assertThrows(IllegalArgumentException::class.java) { data.monitorLine("chuo") }
        assertThrows(IllegalArgumentException::class.java) { data.monitorLine("missing") }
        data.enableTrainDelay(false)
        assertFalse(train.getBoolean("enabled"))
        assertEquals(11, data.monitoredLines().size)
    }

    @Test fun editingOneLinePreservesSectionsFutureFieldsAndUnrelatedSettings() {
        val data = emptyPayload()
        val train = data.obj("settings").obj("trainDelay")
        val external = json("lineId" to "private", "lineName" to "支線", "company" to "独自",
            "sections" to listOf("区間1"), "future" to 123)
        train.put("extra", true).arr("monitoredLines").put(external)
        data.enableTrainDelay(true)
        data.monitorLine("tozai")
        data.removeLine(data.monitoredLines().last())
        assertEquals("private", data.monitoredLines().single().id)
        assertEquals(external.toString(), train.objects("monitoredLines").single().toString())
        assertTrue(train.getBoolean("extra"))
        assertEquals(30, data.obj("settings").getInt("defaultDurationMinutes"))
        val pending = data.monitoredLines().single()
        external.put("lineName", "名称変更")
        assertThrows(IllegalArgumentException::class.java) { data.removeLine(pending) }
        assertEquals("名称変更", data.monitoredLines().single().name)
    }

    @Test fun corruptListsAreNotReplacedWithAnEmptyList() {
        val data = emptyPayload()
        data.obj("settings").obj("trainDelay").put("monitoredLines", "broken")
        assertThrows(IllegalArgumentException::class.java) { data.monitorLine("chuo") }
        assertEquals("broken", data.obj("settings").obj("trainDelay").optString("monitoredLines"))
    }
}
