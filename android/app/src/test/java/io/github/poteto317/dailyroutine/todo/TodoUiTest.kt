package io.github.poteto317.dailyroutine.todo

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createComposeRule
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.DailyTheme
import java.time.LocalDateTime
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "ja-w360dp-h760dp")
class TodoUiTest {
    @get:Rule val ui = createComposeRule()
    private val session = TodoSession()

    private fun restoreWhileWriting(id: String?, open: () -> Unit) {
        val tester = StateRestorationTester(ui)
        tester.setContent { DailyTheme("light") { TodoScreen(session, id) } }
        session.hold = true
        open()
        ui.runOnIdle { assertNotNull(session.finish) }
        tester.emulateSavedInstanceStateRestore()
        ui.runOnIdle { session.hold = false; requireNotNull(session.finish).invoke() }
        ui.onNodeWithText("保存結果を確認してください").assertExists()
        ui.onNodeWithText("一覧に戻る").performClick()
    }

    @Test fun listCreationCannotBeRepeatedFromARestoredDraft() {
        restoreWhileWriting(null) {
            ui.onNodeWithText("リストを追加").performClick()
            ui.onNodeWithText("リスト名").performTextInput("荷物")
            ui.onNodeWithText("作成").performClick()
        }
        ui.onNodeWithText("作成").assertDoesNotExist()
        ui.onNodeWithText("リストを追加").assertIsEnabled()
        assertEquals("荷物", session.data.objects("todoLists").single().todoTitle)
    }

    @Test fun categoryCreationCannotBeRepeatedFromARestoredDraft() {
        restoreWhileWriting(null) {
            ui.onNodeWithText("カテゴリ管理").performClick()
            ui.onNodeWithText("カテゴリを追加").performClick()
            ui.onNodeWithText("カテゴリ名").performTextInput("仕事")
            ui.onNodeWithText("作成").performClick()
        }
        ui.onNodeWithText("作成").assertDoesNotExist()
        assertEquals("仕事", session.data.objects("todoCategories").single().getString("name"))
    }

    @Test fun restoredTodoInputRequiresNewTextAfterAnInterruptedWrite() {
        val id = session.newList("買い物")
        restoreWhileWriting(id) {
            ui.onNodeWithText("Todoを追加").performTextInput("パン")
            ui.onNodeWithText("追加").performClick()
        }
        ui.onNodeWithText("追加").assertIsNotEnabled()
        assertEquals("パン", session.data.todoList(id).todos.single().todoTitle)
        ui.onNodeWithText("Todoを追加").performTextInput("米")
        ui.onNodeWithText("追加").performClick()
        ui.runOnIdle { assertEquals(2, session.data.todoList(id).todos.size) }
    }

    @Test fun createListRetainsInputOnFailureAndAllowsOpeningHiddenLists() {
        ui.setContent { DailyTheme("dark") { TodoScreen(session, null) } }
        ui.onNodeWithText("リストを追加").performClick()
        ui.onNodeWithText("作成").assertIsNotEnabled()
        ui.onNodeWithText("リスト名").performTextInput("旅の準備")
        session.fail = true
        ui.onNodeWithText("作成").performClick()
        ui.onNodeWithText("保存に失敗しました").assertExists()
        ui.onNodeWithText("旅の準備").assertExists()
        assertTrue(session.data.objects("todoLists").isEmpty())
        session.fail = false
        ui.onNodeWithText("作成").performClick()
        ui.onNodeWithContentDescription("「旅の準備」をメニューに表示").performClick()
        ui.onNodeWithContentDescription("「旅の準備」をメニューに表示").assertIsOff()
        val list = session.data.objects("todoLists").single()
        assertEquals("2026-12-27T16:01:00.000Z", list.getString("createdAt"))
        assertTrue(list.getBoolean("isHidden"))
        ui.onNodeWithText("旅の準備").performClick()
        ui.runOnIdle { assertEquals("todo-list-${list.todoId}", session.page) }
    }

    @Test fun addCheckFilterUndoRedoAndCancelDeletion() {
        val id = session.newList("準備")
        ui.setContent { DailyTheme("light") { TodoScreen(session, id) } }
        ui.onNodeWithText("Todoを追加").performTextInput("充電")
        ui.onNodeWithText("追加").performClick()
        ui.onNodeWithText("充電").performClick()
        ui.onNodeWithText("1/1 完了").assertExists()
        ui.onNodeWithText("完了済みを非表示").performClick()
        ui.onNodeWithText("充電").assertDoesNotExist()
        ui.onNodeWithContentDescription("元に戻す").performClick()
        ui.onNodeWithText("充電").assertExists()
        ui.onNodeWithContentDescription("やり直す").performClick()
        ui.onNodeWithText("充電").assertDoesNotExist()
        ui.onNodeWithText("完了済みを表示").performClick()
        ui.onNodeWithContentDescription("「充電」の操作").performClick()
        ui.onNodeWithText("削除").performClick()
        ui.onNodeWithText("キャンセル").performClick()
        ui.onNodeWithText("充電").assertExists()
    }

    @Test fun hierarchySwipesAndFoldKeepChildrenTogether() {
        val id = session.newList("料理", "準備", "洗う")
        ui.setContent { DailyTheme("dark") { TodoScreen(session, id) } }
        ui.onNodeWithContentDescription("リストの操作").performClick()
        ui.onNodeWithText("階層を編集").performClick()
        ui.onNodeWithText("洗う").performTouchInput { swipeRight() }
        ui.runOnIdle { assertEquals(1, session.data.todoList(id).todos.last().depth) }
        ui.onNodeWithText("階層編集を終了").performClick()
        ui.onNodeWithContentDescription("「準備」の子Todoを折りたたむ").performClick()
        ui.onNodeWithText("洗う").assertDoesNotExist()
        ui.onNodeWithContentDescription("「準備」の子Todoを展開").performClick()
        ui.onNodeWithText("洗う").assertExists()
    }

    @Test fun longPressCutAndPasteOrCancelPreserveData() {
        val id = session.newList("旅行", "保険", "地図")
        val other = session.newList("持ち物")
        ui.setContent { DailyTheme("light") { TodoScreen(session, id) } }
        ui.onNodeWithText("保険").performTouchInput { longClick() }
        ui.onNodeWithText("地図").performClick()
        ui.onNodeWithText("切り取り").performClick()
        ui.onNodeWithText("キャンセル").performClick()
        ui.runOnIdle { assertEquals(2, session.data.todoList(id).todos.size) }
        ui.onNodeWithText("地図").performTouchInput { longClick() }
        ui.onNodeWithText("切り取り").performClick()
        ui.onNodeWithText("持ち物").performClick()
        ui.onNodeWithText("ペースト").performClick()
        ui.runOnIdle {
            assertEquals("保険", session.data.todoList(id).todos.single().todoTitle)
            assertEquals("地図", session.data.todoList(other).todos.single().todoTitle)
        }
        ui.onNodeWithContentDescription("元に戻す").performClick()
        ui.runOnIdle {
            assertEquals(2, session.data.todoList(id).todos.size)
            assertTrue(session.data.todoList(other).todos.isEmpty())
        }
    }

    @Test fun categoryRoundTripPreservesDraftAndUsesTheChosenCategoryColor() {
        val id = session.newList("書類", "下書き")
        ui.setContent { DailyTheme("dark") { TodoScreen(session, id) } }
        ui.onNodeWithText("Todoを追加").performTextInput("入力途中")
        ui.onNodeWithContentDescription("リストの操作").performClick()
        ui.onNodeWithText("カテゴリ管理").performClick()
        ui.onNodeWithText("カテゴリを追加").performClick()
        ui.onNodeWithText("カテゴリ名").performTextInput("提出")
        ui.onNodeWithContentDescription("緑").performScrollTo().performClick()
        ui.onNodeWithText("作成").performScrollTo().performClick()
        ui.onNodeWithText("提出").assertExists()
        ui.onNodeWithText("戻る").performClick()
        ui.onNodeWithText("入力途中").assertExists()
        ui.onNodeWithContentDescription("「下書き」の操作").performClick()
        ui.onNodeWithText("編集").performClick()
        ui.onNodeWithText("Todo名").performTextReplacement("清書")
        ui.onNodeWithContentDescription("青").performScrollTo().performClick()
        ui.onNodeWithText("提出").performScrollTo().performClick()
        ui.onNodeWithText("保存").performScrollTo().performClick()
        ui.onNodeWithText("清書").assertExists()
        ui.runOnIdle {
            val item = session.data.todoList(id).todos.single()
            assertEquals("bg-blue-50", item.getString("bgColor"))
            assertEquals("bg-green-50", item.todoDisplayColor(session.data.categories))
        }
    }

    @Test fun insertionAndHandleMenuMoveOnlyWholeFamilies() {
        val id = session.newList("外出", "準備", "地図", "出発")
        session.data.todoList(id).todos[1].put("indent", 1)
        ui.setContent { DailyTheme("light") { TodoScreen(session, id) } }
        ui.onNodeWithContentDescription("「準備」の操作").performClick()
        ui.onNodeWithText("下に追加").performClick()
        ui.onNodeWithText("Todo名").performTextInput("財布")
        ui.onNodeWithText("Todo名").performImeAction()
        ui.onNodeWithContentDescription("「財布」を並べ替え").assertDoesNotExist()
        ui.onNodeWithContentDescription("「準備」を並べ替え").performClick()
        ui.onNodeWithText("1つ下へ").performClick()
        ui.runOnIdle {
            val items = session.data.todoList(id).todos
            assertEquals(listOf("出発", "準備", "財布", "地図"), items.map { it.todoTitle })
            assertEquals(listOf(0, 0, 1, 1), items.map { it.depth })
        }
    }

    @Test fun failedPasteNeverRemovesItemsAndCanBeRetried() {
        val id = session.newList("買う", "ノート")
        val target = session.newList("別リスト")
        ui.setContent { DailyTheme("light") { TodoScreen(session, id) } }
        ui.onNodeWithText("ノート").performTouchInput { longClick() }
        ui.onNodeWithText("切り取り").performClick()
        ui.onNodeWithText("別リスト").performClick()
        session.fail = true
        ui.onNodeWithText("ペースト").performClick()
        ui.onNodeWithText("保存に失敗しました").assertExists()
        assertTrue(session.data.todoList(target).todos.isEmpty())
        assertEquals("ノート", session.data.todoList(id).todos.single().todoTitle)
        session.fail = false
        ui.onNodeWithText("ペースト").performClick()
        ui.runOnIdle {
            assertTrue(session.data.todoList(id).todos.isEmpty())
            assertEquals("ノート", session.data.todoList(target).todos.single().todoTitle)
        }
    }
}

internal class TodoSession : Session {
    override var data by mutableStateOf(emptyPayload())
    override val local = JSONObject()
    override val uid = "test"
    override val email: String? = null
    override val isAdmin = false
    override val isAnonymous = true
    override val now = LocalDateTime.parse("2026-12-27T23:59")
    override fun actionNow(): LocalDateTime = LocalDateTime.parse("2026-12-28T01:01")
    var fail = false
    var hold = false
    var finish: (() -> Unit)? = null
    var page = ""
    var lastMessage = ""
    override fun back() = Unit
    override fun navigate(page: String) { this.page = page }
    override fun message(text: String) { lastMessage = text }
    override fun isCurrent() = true
    override fun editBoth(change: (data: JSONObject, local: JSONObject) -> Unit) = error("save を使用")
    override fun save(change: JSONObject.() -> Unit, onSaved: () -> Unit, onFailed: (String) -> Unit) {
        val next = data.copyJson()
        try {
            next.change()
        } catch (e: IllegalArgumentException) {
            onFailed(e.message.orEmpty())
            return
        }
        if (fail) {
            onFailed("保存に失敗しました")
        } else if (hold) {
            finish = { data = next; onSaved() }
        } else {
            data = next
            onSaved()
        }
    }

    fun newList(name: String, vararg items: String): String {
        val list = data.createTodoList(name, todoTime(now))
        items.forEach { list.addTodo(it, todoTime(now)) }
        return list.todoId
    }
}
