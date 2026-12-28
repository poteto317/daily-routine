package io.github.poteto317.dailyroutine.logs

import android.graphics.Bitmap
import androidx.compose.runtime.*
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createComposeRule
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.DailyTheme
import java.io.ByteArrayOutputStream
import java.time.LocalDateTime
import kotlinx.coroutines.awaitCancellation
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "ja-w360dp-h760dp")
class LogsUiTest {
    @get:Rule val ui = createComposeRule()
    private val session = LogsSession()

    private fun render(screen: @Composable (Session) -> Unit) {
        ui.setContent { DailyTheme("dark") { screen(session) } }
    }

    private fun tap(text: String) = ui.onNodeWithText(text).performScrollTo().performClick()

    @Test fun journalKeepsFirstInputDayAndFormSurvivesSaveFailure() {
        render { JournalScreen(it) }
        tap("日記を書く")
        ui.onNodeWithText("タイトル").performTextInput("大晦日")
        ui.runOnIdle {
            session.now = session.now.plusMinutes(2)
            session.fail = true
        }
        ui.onNodeWithText("保存").performClick()
        ui.onNodeWithText("保存に失敗しました。").assertExists()
        ui.onNodeWithText("大晦日").assertExists()
        ui.runOnIdle { session.fail = false }
        ui.onNodeWithText("保存").performClick()
        ui.runOnIdle {
            val entry = session.data.records(Log.Journal).single()
            assertEquals("2026-12-31", entry.date.toString())
            assertEquals("大晦日", entry.text("title"))
        }
    }

    @Test fun weeklyEditorKeepsTheSelectedMondayAndRejectsEmptyContent() {
        render { WeeklyLogScreen(it) }
        ui.onNodeWithText("次の週").assertIsNotEnabled()
        tap("前の週")
        tap("業務日誌を書く")
        ui.onNodeWithText("保存").performClick()
        ui.onNodeWithText("本文を入力してください。").assertExists()
        ui.onNodeWithText("本文").performTextInput("先週分")
        ui.onNodeWithText("保存").performClick()
        ui.runOnIdle {
            assertEquals("2026-12-21", session.data.records(Log.Weekly).single().text("weekStart"))
        }
    }

    @Test fun oldJournalOpensFromCalendarAndCanMoveToAnotherDay() {
        val day = session.today.minusDays(10)
        session.data.saveJournal(day, session.today, "先週の記録", "")
        render { JournalScreen(it) }
        ui.onNodeWithContentDescription("${day.label()}の記録を表示")
            .performScrollTo().assertIsDisplayed().performClick().assertIsSelected()
        ui.onNode(hasScrollToIndexAction()).performScrollToNode(hasText("先週の記録"))
        tap("編集")
        ui.onNodeWithContentDescription("前の日").performClick()
        ui.onNodeWithText("保存").performClick()
        ui.runOnIdle {
            assertEquals(day.minusDays(1), session.data.records(Log.Journal).single().date)
            assertFalse(session.data.obj("journalHistory").has(day.toString()))
        }
    }

    @Test fun weeklyDraftIsPinnedUntilSavedEvenWhenANewWeekStarts() {
        val monday = session.today.weekStart()
        render { WeeklyLogScreen(it) }
        tap("業務日誌を書く")
        ui.onNodeWithText("本文").performTextInput("先週末")
        ui.runOnIdle { session.now = monday.plusWeeks(1).atStartOfDay() }
        ui.onNodeWithText("保存").performClick()
        ui.runOnIdle { assertEquals(monday, session.data.records(Log.Weekly).single().date) }
        ui.onNodeWithText("次の週").assertIsEnabled()
        tap("次の週")
        ui.onNodeWithText("業務日誌を書く").assertExists()
    }

    @Test fun recreatingDuringJournalSaveKeepsTheDraftButNeverDuplicatesIt() {
        session.delayWrite = true
        val tester = StateRestorationTester(ui)
        tester.setContent { DailyTheme("light") { JournalScreen(session) } }
        tap("日記を書く")
        ui.onNodeWithText("タイトル").performTextInput("大晦日")
        ui.onNodeWithText("保存").performClick()
        tester.emulateSavedInstanceStateRestore()
        ui.onNodeWithText("大晦日").assertExists()
        ui.onNodeWithText("保存").assertIsNotEnabled()
        ui.runOnIdle { session.finishWrite() }
        ui.onNodeWithText("保存").assertIsNotEnabled()
        ui.onNodeWithText("保存中に画面", substring = true).assertExists()
        ui.runOnIdle { assertEquals(1, session.data.records(Log.Journal).size) }
    }

    @Test fun recreatingDuringWorkoutSaveRequiresANewInputBeforeAnotherAdd() {
        session.delayWrite = true
        val tester = StateRestorationTester(ui)
        tester.setContent { DailyTheme("light") { WorkoutScreen(session) } }
        tap("ランニング")
        tap("種目を選ぶ")
        ui.onNodeWithText("ジョギング").performClick()
        ui.onNodeWithText("消費カロリー（kcal）").performScrollTo().performTextInput("200")
        tap("記録を追加")
        tester.emulateSavedInstanceStateRestore()
        ui.onNodeWithText("記録を追加").performScrollTo().assertIsNotEnabled()
        ui.runOnIdle { session.finishWrite() }
        ui.onNodeWithText("記録を追加").assertIsNotEnabled()
        tap("入力をリセット")
        ui.onNodeWithText("記録を追加").performScrollTo().assertIsEnabled()
        ui.onNodeWithText("種目を選ぶ").assertExists()
        ui.runOnIdle { assertEquals(1, session.data.records(Log.Workout).size) }
    }

    @Test fun restoredJournalDraftKeepsDateAndTextInLightTheme() {
        val tester = StateRestorationTester(ui)
        tester.setContent { DailyTheme("light") { JournalScreen(session) } }
        tap("日記を書く")
        ui.onNodeWithText("タイトル").performTextInput("未保存")
        ui.runOnIdle { session.now = session.now.plusMinutes(2) }
        tester.emulateSavedInstanceStateRestore()
        ui.onNodeWithText("未保存").assertExists()
        ui.onNodeWithText("保存").performClick()
        ui.runOnIdle {
            assertEquals("2026-12-31", session.data.records(Log.Journal).single().date.toString())
        }
    }

    @Test fun weightChartHasAnAccessibleSummaryAndSupportsTappingAPastDay() {
        val first = session.today.minusDays(5)
        session.data.saveWeight(first, "65", "")
        session.data.saveWeight(session.today.minusDays(3), "64", "")
        session.data.saveWeight(session.today, "64.2", "")
        render { WeightScreen(it) }
        ui.onNodeWithContentDescription("体重の推移、3件", substring = true)
            .performScrollTo().performTouchInput { click(Offset(10f, center.y)) }
        ui.onNodeWithText("${first.label()}　65.0 kg").assertExists()
        ui.onNodeWithText("期間中の変化　-0.8 kg").assertExists()
    }

    @Test fun newWeightUsesSaveDayAndDeletionRequiresConfirmation() {
        render { WeightScreen(it) }
        tap("体重を記録")
        ui.onNodeWithText("体重（kg）").performTextInput("62.5")
        ui.runOnIdle { session.now = session.now.plusMinutes(2) }
        ui.onNodeWithText("保存").performClick()
        ui.runOnIdle { assertEquals(session.today, session.data.records(Log.Weight).single().date) }
        ui.onAllNodesWithText("削除")[0].performScrollTo().performClick()
        ui.onNodeWithText("キャンセル").performClick()
        ui.runOnIdle { assertEquals(1, session.data.records(Log.Weight).size) }
        ui.onAllNodesWithText("削除")[0].performScrollTo().performClick()
        ui.onNodeWithText("実行する").performClick()
        ui.runOnIdle { assertTrue(session.data.records(Log.Weight).isEmpty()) }
    }

    @Test fun newMealUsesSaveDayAndKeepsTheChosenMealType() {
        render { MealScreen(it) }
        tap("食事を追加")
        tap("間食")
        ui.onNodeWithText("食事内容").performScrollTo().performTextInput("りんご")
        ui.runOnIdle { session.clock = session.now.plusMinutes(2) }
        ui.onNodeWithText("保存").performClick()
        ui.runOnIdle {
            val entry = session.data.records(Log.Meal).single()
            assertEquals(session.today.plusDays(1), entry.date)
            assertEquals("snack", entry.text("mealType"))
        }
    }

    @Test fun mealsCanSwitchToHistoryWithoutRepeatingTodaysEntries() {
        session.data.saveMeal(session.today, "lunch", "12:00", "おにぎり", "")
        session.data.saveMeal(session.today.minusDays(1), "dinner", "19:00", "焼き魚", "")
        render { MealScreen(it) }
        ui.onAllNodesWithText("おにぎり").assertCountEquals(1)
        ui.onNodeWithText("焼き魚").assertDoesNotExist()
        tap("最近の記録")
        ui.onAllNodesWithText("おにぎり").assertCountEquals(1)
        ui.onNode(hasScrollToIndexAction()).performScrollToNode(hasText("焼き魚"))
        ui.onNodeWithText("焼き魚").assertIsDisplayed()
    }

    @Test fun exerciseManagementChecksDuplicatesAndAddsOnlyCustomItems() {
        render { ExercisesScreen(it) }
        tap("種目を追加")
        ui.onNodeWithText("種目名").performTextInput("スクワット")
        ui.onNodeWithText("保存").performClick()
        ui.onNodeWithText("同じ種類に同名の種目があります。").assertExists()
        ui.onNodeWithText("種目名").performTextReplacement("ゴブレットスクワット")
        ui.onNodeWithText("保存").performClick()
        ui.runOnIdle {
            assertEquals(1, session.data.objects("workoutExercises").size)
            assertEquals("ゴブレットスクワット", session.data.exercises().first().name)
        }
    }

    @Test fun workoutSelectionIsResetWhenSwitchingLabelsAndAnonymousPhotoIsDisabled() {
        render { WorkoutScreen(it) }
        ui.onNodeWithText("撮影する").assertDoesNotExist()
        tap("種目を選ぶ")
        ui.onNodeWithText("ベンチプレス").performClick()
        tap("ランニング")
        ui.onNodeWithText("ベンチプレス").assertDoesNotExist()
        ui.onNodeWithText("種目を選ぶ").assertExists()
        tap("種目を選ぶ")
        ui.onNodeWithText("ジョギング").performClick()
        ui.onNodeWithText("消費カロリー（kcal）").performScrollTo().performTextInput("200")
        tap("記録を追加")
        ui.runOnIdle {
            val run = session.data.records(Log.Workout).single()
            assertEquals("ジョギング", run.text("exerciseName"))
            assertEquals("200 kcal", workoutSummary(run))
        }
    }

    @Test fun photoRequiresExplicitConsentAndCanBeCancelledThenRetriedWithNoNetwork() {
        session.isAnonymous = false
        val initialOptions = session.data.exercises().take(2)
        var options by mutableStateOf(initialOptions)
        val photo = PhotoStatus()
        val image = ByteArrayOutputStream().apply {
            val bitmap = Bitmap.createBitmap(16, 16, Bitmap.Config.ARGB_8888)
            check(bitmap.compress(Bitmap.CompressFormat.JPEG, 80, this))
            bitmap.recycle()
        }.toByteArray()
        var calls = 0
        var chosen: String? = null
        render {
            androidx.compose.foundation.layout.Column {
                WorkoutPhoto(it, options, photo, upload = PhotoUpload({ session.uid }, { true }), call = { _, request ->
                    assertFalse(request.getString("image").contains('\n'))
                    calls++
                    if (calls == 1) awaitCancellation()
                    val result = if (calls == 2) initialOptions else initialOptions.take(1)
                    json("exerciseIds" to result.map { option -> option.id })
                }) { chosen = it }
            }
        }
        ui.runOnIdle { photo.pending = image }
        ui.onNodeWithText("Anthropic に渡ります", substring = true)
            .assertExists()
        ui.onNodeWithText("キャンセル").performClick()
        ui.runOnIdle { assertEquals(0, calls); photo.pending = image }
        ui.onNodeWithText("送信して判定").performClick()
        ui.waitUntil(5_000) { calls == 1 }
        ui.runOnIdle { options = emptyList() }
        ui.onNodeWithText("中止").performClick()
        ui.runOnIdle { options = initialOptions }
        ui.onNodeWithText("撮影する").assertIsEnabled()
        ui.runOnIdle { assertNull(chosen); photo.pending = image }
        ui.onNodeWithText("送信して判定").performClick()
        ui.waitUntil(5_000) { photo.candidates.size == 2 }
        ui.onNodeWithText("スクワット").performClick()
        ui.runOnIdle { assertEquals(options[1].id, chosen) }
        ui.runOnIdle { photo.pending = image }
        ui.onNodeWithText("送信して判定").performClick()
        ui.waitUntil(5_000) { chosen == initialOptions.first().id }
    }
}

private class LogsSession : Session {
    override var data by mutableStateOf(emptyPayload())
    override val local = JSONObject()
    override var now by mutableStateOf(LocalDateTime.of(2026, 12, 31, 23, 59))
    var clock: LocalDateTime? = null
    override fun actionNow() = clock ?: now
    override val uid = "logs-ui"
    override val email: String? = null
    override val isAdmin = false
    override var isAnonymous = true
    var fail = false
    var delayWrite = false
    private var pending: (() -> Unit)? = null
    fun finishWrite() {
        delayWrite = false
        requireNotNull(pending).invoke()
        pending = null
    }

    override fun isCurrent() = true
    override fun save(change: JSONObject.() -> Unit, onSaved: () -> Unit, onFailed: (String) -> Unit) {
        if (delayWrite) {
            check(pending == null)
            pending = { save(change, onSaved, onFailed) }
            return
        }
        if (fail) return onFailed("保存に失敗しました。")
        try {
            data = data.copyJson().apply(change)
        } catch (e: IllegalArgumentException) {
            return onFailed(e.message.orEmpty())
        }
        onSaved()
    }

    override fun editBoth(change: (JSONObject, JSONObject) -> Unit) = error("Unexpected edit")
    override fun message(text: String) = Unit
    override fun navigate(page: String) = Unit
    override fun back() = Unit
}
