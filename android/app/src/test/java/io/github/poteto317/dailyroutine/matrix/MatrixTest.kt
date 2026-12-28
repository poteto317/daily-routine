package io.github.poteto317.dailyroutine.matrix

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class MatrixTest {
    private val local = JSONObject()
    private val sample = JSONObject(
        """
        {
          "categories": [{
            "id":"login","title":"認証（Auth）",
            "items":[
              {"id":"1","label":"登録","pc":"unchecked","sp":"unchecked","note":""},
              {"id":"2","label":"ログイン","pc":"unchecked","sp":"unchecked","note":""},
              {"id":"3","label":"ログアウト","pc":"unchecked","sp":"unchecked","note":""}
            ]
          }],
          "details": {"2":[
            {"id":"2-a","scenario":"携帯で操作","expected":"成功","pc":"unchecked","sp":"unchecked","note":"初期メモ"},
            {"id":"2-b","scenario":"間違ったパスワード","expected":"エラー表示","pc":"unchecked","sp":"unchecked","note":""}
          ]}
        }
        """.trimIndent(),
    )
    private fun matrix() = Matrix(sample, local)

    @Test
    fun everyWebItemRetainsItsScenariosExpectationsAndInitialNotesInOrder() {
        val web = JSONObject(File("src/main/assets/matrix.json").readText())
        val matrix = Matrix(web, local)
        val categories = web.getJSONArray("categories")
        val cases = web.getJSONObject("details")
        assertEquals(categories.length(), matrix.categories.size)
        matrix.categories.forEachIndexed { i, category ->
            val source = categories.getJSONObject(i)
            assertEquals(source.getString("id"), category.id)
            assertEquals(source.getString("title"), category.title)
            assertEquals(source.optJSONObject("badge")?.getString("text"), category.badge)
            val items = source.getJSONArray("items")
            assertEquals(items.length(), category.items.size)
            category.items.forEachIndexed { j, item ->
                val raw = items.getJSONObject(j)
                assertEquals(raw.getString("id"), item.id)
                assertEquals(raw.getString("label"), item.label)
                assertEquals(raw.getString("note"), item.note)
                val details = cases.optJSONArray(item.id)
                assertEquals(details?.length() ?: 0, item.details.size)
                item.details.forEachIndexed { k, detail ->
                    val original = checkNotNull(details).getJSONObject(k)
                    assertEquals(original.getString("id"), detail.id)
                    assertEquals(original.getString("scenario"), detail.label)
                    assertEquals(original.getString("expected"), detail.expected)
                    assertEquals(original.getString("note"), detail.note)
                }
            }
        }
        assertEquals(matrix.items.size, matrix.stats.unchecked)
        assertEquals(0, matrix.stats.progress)
        assertEquals(0, local.length())
    }

    @Test
    fun rapidTapsUseTheLatestDeviceValueEvenBeforeTheScreenRedraws() {
        val first = matrix().items.first()
        first.toggle(local, Device.SP)
        for (status in listOf(Status.OK, Status.NG, Status.NA, Status.UNCHECKED)) {
            first.toggle(local, Device.PC)
            val row = matrix().items.first()
            assertEquals(status, row.pc)
            assertEquals(Status.OK, row.sp)
        }
    }

    @Test
    fun detailResultsDriveTheirParentAndMixedOkAndNaStayUnchecked() {
        val parent = matrix().items[1]
        parent.toggle(local, Device.PC)
        assertEquals(0, local.length())
        val (a, b) = parent.details
        a.toggle(local, Device.PC)
        b.toggle(local, Device.PC)
        assertEquals(Status.OK, matrix().items[1].pc)
        b.toggle(local, Device.PC)
        assertEquals(Status.NG, matrix().items[1].pc)
        assertEquals(1, matrix().items[1].okCount(Device.PC))
        assertEquals(0, matrix().items[1].okCount(Device.SP))
        b.toggle(local, Device.PC)
        assertEquals(Status.UNCHECKED, matrix().items[1].pc)
        repeat(2) { a.toggle(local, Device.PC) }
        assertEquals(Status.NA, matrix().items[1].pc)
        assertEquals(Status.UNCHECKED, matrix().items[1].sp)
    }

    @Test
    fun countsIncludeNgAndUncheckedTogetherAndBothDevicesMustPassForOk() {
        val (one, two, three) = matrix().items
        one.toggle(local, Device.SP)
        one.toggle(local, Device.PC)
        repeat(2) { two.details.first().toggle(local, Device.SP) }
        three.toggle(local, Device.PC)
        repeat(3) { three.toggle(local, Device.SP) }
        val overview = matrix()
        assertEquals(1, overview.stats.ok)
        assertEquals(1, overview.stats.ng)
        assertEquals(1, overview.stats.unchecked)
        assertEquals(67, overview.stats.progress)
        assertEquals(1, overview.categories.single().stats.ng)
        val details = MatrixStats(overview.items[1].details)
        assertEquals(1, details.ng)
        assertEquals(2, details.unchecked)
        assertEquals(0, MatrixStats(emptyList()).progress)
    }

    @Test
    fun searchIncludesDetailsAndNotesWhileStatusUsesEitherAggregatedDevice() {
        val (first, second) = matrix().items
        first.setNote(local, "Chrome")
        repeat(2) { second.details.last().toggle(local, Device.SP) }
        val category = matrix().categories.single()
        fun ids(text: String, filter: Status? = null) = category.matching(text, filter).map { it.id }
        assertEquals(listOf("1", "2", "3"), ids(" auth "))
        assertEquals(listOf("1"), ids("CHROME"))
        assertEquals(listOf("2"), ids("2-b"))
        assertEquals(listOf("2"), ids("初期メモ"))
        assertEquals(listOf("2"), ids("エラー表示", Status.NG))
        assertEquals(listOf("2"), ids("携帯で操作", Status.UNCHECKED))
        assertEquals(listOf("2"), ids("ログ", Status.NG))
        assertTrue(ids("登録", Status.NG).isEmpty())
        assertEquals(3, category.stats.total)
    }

    @Test
    fun aMatchInsideACaseOpensAtThatCaseWhileAnItemMatchKeepsTheOverviewVisible() {
        val parent = matrix().items[1]
        parent.details.last().setNote(local, "再試験")
        val restored = matrix().items[1]
        assertEquals(1, restored.matchingCaseIndex(" 再試験 "))
        assertEquals(0, restored.matchingCaseIndex("携帯"))
        assertEquals(-1, restored.matchingCaseIndex("ログイン"))
        assertEquals(-1, restored.matchingCaseIndex(""))
    }

    @Test
    fun editsSurviveReloadWithoutFreezingScenarioTextAndResetOnlyRemovesMatrixResults() {
        local.put("other", 42)
        val parent = matrix().items[1]
        parent.setNote(local, "親のメモ")
        parent.details.first().setNote(local, "")
        parent.details.last().setNote(local, "メモ\n2行目")
        parent.details.last().toggle(local, Device.SP)
        val saved = local.toString()
        assertFalse(saved.contains("携帯で操作"))
        val source = sample.getJSONObject("details").getJSONArray("2")
        source.getJSONObject(0).put("scenario", "変更後の手順")
        val restored = Matrix(sample, JSONObject(saved)).items[1]
        assertEquals("親のメモ", restored.note)
        assertEquals("変更後の手順", restored.details.first().label)
        assertEquals("", restored.details.first().note)
        assertEquals("メモ\n2行目", restored.details.last().note)
        assertEquals(Status.OK, restored.details.last().sp)
        resetMatrix(local)
        assertEquals(42, local.getInt("other"))
        assertEquals("", matrix().items[1].note)
        assertEquals("初期メモ", matrix().items[1].details.first().note)
        assertEquals(Status.UNCHECKED, matrix().items[1].details.last().sp)
    }

    @Test
    fun insertingAnEarlierCaseDoesNotTransferExistingResultsToIt() {
        val original = matrix().items[1].details.last()
        original.setNote(local, "保存済み")
        original.toggle(local, Device.SP)
        val cases = sample.getJSONObject("details").getJSONArray("2")
        cases.put(cases.getJSONObject(1))
        cases.put(1, JSONObject(cases.getJSONObject(0).toString()).put("id", "2-new"))
        val updated = matrix().items[1].details
        assertEquals(Status.UNCHECKED, updated[1].sp)
        assertEquals("初期メモ", updated[1].note)
        assertEquals(Status.OK, updated[2].sp)
        assertEquals("保存済み", updated[2].note)
    }
}
