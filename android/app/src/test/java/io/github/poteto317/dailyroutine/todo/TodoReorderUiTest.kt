package io.github.poteto317.dailyroutine.todo

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.v2.createComposeRule
import io.github.poteto317.dailyroutine.ui.DailyTheme
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "ja-w360dp-h760dp")
class TodoReorderUiTest {
    @get:Rule val ui = createComposeRule()
    private val session = TodoSession()
    private val id = session.newList("一覧", "A", "B", "C", "D", "E")

    private fun groups() {
        val cat = session.data.createTodoCategory("仕事", null, todoTime(session.now))
        val rows = session.data.todoList(id).todos
        rows.take(2).forEach { it.put("categoryId", cat.todoId) }
        rows.last().toggleTodo()
        ui.setContent { DailyTheme("dark") { TodoScreen(session, id) } }
    }

    private fun assertOrder(vararg expected: String) {
        ui.runOnIdle { assertEquals(expected.toList(), session.data.todoList(id).todos.map { it.todoTitle }) }
    }

    @Test fun menuAtSectionStartDoesNotOfferTargetsInOtherCategoriesOrCompletedItems() {
        groups()
        ui.onNodeWithContentDescription("「C」を並べ替え").performClick()
        ui.onNodeWithText("1つ上へ").assertDoesNotExist()
        ui.onNodeWithText("先頭へ").assertDoesNotExist()
        ui.onNodeWithText("末尾へ").assertDoesNotExist()
        ui.onNodeWithText("1つ下へ").performClick()
        assertOrder("A", "B", "D", "C", "E")
        ui.onNodeWithContentDescription("「E」を並べ替え").assertDoesNotExist()
    }

    @Test fun draggingPastCategoryStopsAtLastPermittedRow() {
        groups()
        ui.onNodeWithContentDescription("「A」を並べ替え").performTouchInput {
            swipe(center, center + Offset(0f, height * 7f), durationMillis = 480)
        }
        assertOrder("B", "A", "C", "D", "E")
        assertTrue(session.lastMessage.isEmpty())
    }

    @Test fun defaultMenuKeepsUnrestrictedFirstAndLastMovesIncludingHiddenRows() {
        val hidden = session.newList("非表示")
        session.data.todoList(hidden).put("isHidden", true)
        session.newList("平日")
        session.newList("週末")
        ui.setContent { DailyTheme("light") { TodoScreen(session, null) } }
        ui.onNodeWithContentDescription("「一覧」を並べ替え").performClick()
        ui.onNodeWithText("末尾へ").performClick()
        ui.runOnIdle {
            assertEquals(listOf("非表示", "平日", "週末", "一覧"), session.data.orderedTodoLists().map { it.todoTitle })
        }
        ui.onNodeWithContentDescription("「週末」を並べ替え").performClick()
        ui.onNodeWithText("先頭へ").performClick()
        ui.runOnIdle {
            assertEquals(listOf("週末", "非表示", "平日", "一覧"), session.data.orderedTodoLists().map { it.todoTitle })
        }
    }
}
