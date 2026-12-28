package io.github.poteto317.dailyroutine.finance

import androidx.compose.runtime.*
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createComposeRule
import io.github.poteto317.dailyroutine.core.*
import io.github.poteto317.dailyroutine.ui.DailyTheme
import io.github.poteto317.dailyroutine.ui.Action
import io.github.poteto317.dailyroutine.ui.Page
import java.time.LocalDateTime
import java.time.YearMonth
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35], qualifiers = "ja-w360dp-h760dp")
class FinanceUiTest {
    @get:Rule val ui = createComposeRule()
    private val s = FinanceSession()

    private fun render(shopping: Boolean = false) {
        ui.setContent {
            DailyTheme(if (shopping) "dark" else "light") {
                if (shopping) ShoppingScreen(s) else BudgetScreen(s)
            }
        }
    }

    private fun tap(label: String) {
        ui.onNodeWithText(label).performScrollTo().performClick()
    }

    private fun field(label: String, text: String) {
        ui.onNodeWithText(label).performScrollTo().performTextReplacement(text)
    }

    private fun submitPurchase() = ui.onNode(hasText("購入を記録") and hasClickAction()).performScrollTo().performClick()

    @Test fun manualFormRechecksMidnightAndPreservesInputOnWriteFailure() {
        render()
        tap("＋ 支出を記録")
        field("金額（円）", "0")
        ui.onNodeWithText("追加").assertIsNotEnabled()
        ui.runOnIdle { s.now = s.now.plusMinutes(2); s.fail = true }
        ui.onNodeWithText("追加").assertIsEnabled()
        tap("追加")
        ui.runOnIdle { assertEquals(1, s.attempts) }
        ui.onNodeWithText("保存に失敗しました。").assertExists()
        ui.onNodeWithText("0").assertExists()
        ui.runOnIdle { s.fail = false }
        tap("追加")
        ui.runOnIdle {
            val old = s.data.monthRows(YearMonth.of(2026, 12)).single()
            assertEquals("2026-12-31", old.word("date"))
            assertEquals(0L, old.yen)
        }
    }

    @Test fun noAnonymousPhotoUploadAndManualInputRemainsAvailable() {
        render()
        tap("レシートから登録")
        ui.onNodeWithText("撮影する").assertDoesNotExist()
        ui.onNodeWithText("写真を選ぶ").assertDoesNotExist()
        tap("手入力に切り替える")
        field("金額（円）", "４９８")
        ui.onNodeWithText("追加").assertIsEnabled()
        tap("追加")
        ui.runOnIdle { assertEquals(1, s.attempts) }
        ui.runOnIdle { assertEquals(498L, s.data.checkoutDay(s.today).expenses.single().yen) }
    }

    @Test fun namedCategoryAndMonthlyIncomeAreSavedFromKeyboard() {
        render()
        tap("カテゴリ管理")
        tap("＋ 追加")
        field("カテゴリ名", "  食費  ")
        ui.onNodeWithText("カテゴリ名").performImeAction()
        ui.onNodeWithText("食費").assertExists()
        tap("家計簿に戻る")
        tap("月次サマリー ›")
        tap("収入・固定費・変動費を編集")
        ui.onAllNodesWithText("＋ 追加")[0].performScrollTo().performClick()
        field("項目名", "給与")
        field("金額（円）", "320000")
        ui.onNodeWithText("金額（円）").performImeAction()
        ui.runOnIdle {
            assertEquals("食費", s.data.checkoutCategories().values.single())
            assertEquals(320000, s.data.allowance().total.toInt())
        }
    }

    @Test fun wishOfferPrefillsProductAndStoreButNeverAssumesActualPrice() {
        render(shopping = true)
        tap("いつか買う")
        tap("＋ 追加")
        field("品名", "コーヒー")
        tap("追加する")
        tap("＋ 候補を追加")
        field("製品名", "ドリップ")
        field("購入先（任意）", "駅前店")
        field("予定価格（円・任意）", "980")
        tap("候補を保存")
        tap("この製品を買った")
        ui.onNodeWithText("予定価格 980円").assertExists()
        ui.onNodeWithText("ドリップ").assertExists()
        ui.onNodeWithText("駅前店").assertExists()
        submitPurchase()
        ui.runOnIdle {
            val purchase = s.data.objects("shoppingItems").single().purchases.single()
            assertEquals("pending", purchase.word("budget"))
            assertTrue(purchase.isNull("amount"))
            assertTrue(s.data.checkoutDay(s.today).expenses.isEmpty())
        }
    }

    @Test fun automaticReceiptMatchAndPurchaseUndoKeepOneExpense() {
        s.data.putItem("洗剤")
        s.data.postReceipt(300, PaymentReview(s.data.checkoutDay(s.today), emptyList()))
        render(shopping = true)
        tap("買った")
        field("購入金額（円・任意）", "300")
        ui.onNodeWithText("同日・同額の1件を選びました。", substring = true).assertExists()
        submitPurchase()
        ui.runOnIdle { assertEquals(1, s.data.checkoutDay(s.today).expenses.single().objects("purchaseLinks").size) }
        tap("購入履歴")
        tap("洗剤")
        ui.onNode(hasScrollToIndexAction()).performScrollToNode(hasText("最新の購入を取り消す"))
        tap("最新の購入を取り消す")
        tap("取り消す")
        ui.runOnIdle {
            val receipt = s.data.checkoutDay(s.today).expenses.single()
            assertEquals(300L, receipt.yen)
            assertTrue(receipt.objects("purchaseLinks").isEmpty())
            assertTrue(s.data.objects("shoppingItems").single().purchases.isEmpty())
        }
    }

    @Test fun sameDateUpdatesRequireRecheckingAndAnExplicitChoice() {
        s.data.putItem("水")
        render(shopping = true)
        tap("買った")
        field("購入金額（円・任意）", "350")
        ui.runOnIdle {
            s.data = s.data.copyJson().apply {
                repeat(2) { postReceipt(350, PaymentReview(checkoutDay(s.today), emptyList())) }
            }
        }
        ui.onNodeWithText(REVIEW_CHANGED).assertExists()
        tap("最新の支出を確認")
        ui.onNode(hasText("購入を記録") and hasClickAction()).assertIsNotEnabled()
        tap("別の会計として登録")
        submitPurchase()
        ui.runOnIdle { assertEquals(3, s.data.checkoutDay(s.today).expenses.size) }
    }

    @Test fun editingUsesTheLastTypedAmountAndMovesIntoFebruaryOnlyOnce() {
        val destination = YearMonth.from(s.today).plusMonths(2)
        val old = s.data.writeExpense(s.today, 200, s.today)
        ui.setContent {
            DailyTheme("dark") { ExpenseEditor(s, old.refId, s.today, {}, {}) }
        }
        field("金額（円）", "430")
        field("金額（円）", "290")
        tap("翌月")
        tap("翌月")
        tap("保存")
        ui.runOnIdle {
            val changed = s.data.monthRows(destination).single()
            assertEquals("2027-02-28", changed.word("date"))
            assertEquals(290L, changed.yen)
            assertEquals(old.refId, changed.refId)
            assertTrue(s.data.monthRows(YearMonth.from(s.today)).isEmpty())
        }
    }

    @Test fun repeatSuggestionIsDeferredUntilDueAndRestoresTheFixedOption() {
        s.data.putItem("洗濯洗剤", ShopKind.REPEAT, cycle = Cycle(14, s.today))
        render(shopping = true)
        tap("まだ必要ない")
        ui.onNodeWithText("今買うものはありません").assertExists()
        tap("繰り返し")
        tap("詳細 ›")
        tap("品目を編集")
        tap("購入間隔を自動調整")
        tap("変更を保存")
        ui.runOnIdle {
            val cycle = s.data.objects("shoppingItems").single().cycle()!!
            assertEquals(17, cycle.days)
            assertEquals(s.today.plusDays(3), cycle.due)
            assertTrue(cycle.deferred)
            assertFalse(cycle.automatic)
        }
    }

    @Test fun receiptSelectionMergesSeveralItemsAndAdoptsTheChosenCategory() {
        val category = s.data.putBudgetEntry(BudgetKind.CATEGORY, "食品")
        for ((name, amount) in listOf("牛乳" to 210L, "バナナ" to 270L)) {
            val item = s.data.putItem(name)
            s.data.buy(item, s.today, s.today, amount, PaymentReview(s.data.checkoutDay(s.today), emptyList()))
        }
        ui.setContent {
            DailyTheme("light") {
                Page {
                    val review = checkoutOptions(s, rememberCheckout(s, s.today), MatchMode.RECEIPT, 450)
                    Action("登録", review != null) {
                        s.save({ postReceipt(450, checkNotNull(review)) }, {}, { fail(it) })
                    }
                }
            }
        }
        ui.onNodeWithText("登録").assertIsNotEnabled()
        tap("牛乳  #1")
        tap("バナナ  #2")
        ui.onNodeWithText("品目の合計が 30円 多くなります。").assertExists()
        tap("変更")
        ui.onNodeWithText("食品").performClick()
        tap("登録")
        ui.runOnIdle {
            val receipt = s.data.checkoutDay(s.today).expenses.single()
            assertEquals(450L, receipt.yen)
            assertEquals(category.refId, receipt.word("categoryId"))
            assertEquals(2, receipt.objects("purchaseLinks").size)
        }
    }

    @Test fun explicitSeparatePaymentAndAmountSurviveRotation() {
        s.data.putItem("水")
        s.data.postReceipt(300, PaymentReview(s.data.checkoutDay(s.today), emptyList()))
        val tester = StateRestorationTester(ui)
        tester.setContent { DailyTheme("dark") { ShoppingScreen(s) } }
        tap("買った")
        field("購入金額（円・任意）", "300")
        tap("別の会計として登録")
        tester.emulateSavedInstanceStateRestore()
        ui.onNodeWithText("300").assertExists()
        ui.onNodeWithText("別の会計として登録").assertIsSelected()
        submitPurchase()
        ui.runOnIdle { assertEquals(2, s.data.checkoutDay(s.today).expenses.size) }
    }

    @Test fun rotationCannotApproveAChangedDayOnBehalfOfTheUser() {
        s.data.putItem("水")
        val tester = StateRestorationTester(ui)
        tester.setContent { DailyTheme("light") { ShoppingScreen(s) } }
        tap("買った")
        field("購入金額（円・任意）", "300")
        ui.runOnIdle {
            s.data = s.data.copyJson().apply { postReceipt(300, PaymentReview(checkoutDay(s.today), emptyList())) }
        }
        ui.onNodeWithText(REVIEW_CHANGED).assertExists()
        tester.emulateSavedInstanceStateRestore()
        ui.onNodeWithText(REVIEW_CHANGED).assertExists()
        ui.onNode(hasText("購入を記録") and hasClickAction()).assertIsNotEnabled()
    }

    @Test fun interruptedSaveCannotSubmitTwiceAfterRecreation() {
        val tester = StateRestorationTester(ui)
        tester.setContent { DailyTheme("light") { BudgetScreen(s) } }
        tap("＋ 支出を記録")
        field("金額（円）", "415")
        ui.runOnIdle { s.deferCompletion = true }
        tap("追加")
        ui.onNodeWithText("保存中…").assertIsNotEnabled()
        tester.emulateSavedInstanceStateRestore()
        ui.onNodeWithText("追加").assertIsNotEnabled()
        tap("キャンセル")
        ui.runOnIdle {
            assertEquals(1, s.attempts)
            assertEquals(415L, s.data.checkoutDay(s.today).expenses.single().yen)
        }
    }

    @Test fun recreatedEditorCannotOverwriteAnItemChangedBySync() {
        val original = s.data.putItem("茶")
        val tester = StateRestorationTester(ui)
        tester.setContent { DailyTheme("light") { ShoppingScreen(s) } }
        tap("詳細 ›")
        tap("品目を編集")
        field("品名", "お茶")
        ui.runOnIdle { s.data = s.data.copyJson().apply { putItem("水", old = original) } }
        tester.emulateSavedInstanceStateRestore()
        ui.onNodeWithText("変更を保存").assertDoesNotExist()
        ui.runOnIdle { assertEquals("水", s.data.objects("shoppingItems").single().word("name")) }
    }
}

private class FinanceSession : Session {
    override var data by mutableStateOf(emptyPayload())
    override val local = JSONObject()
    override var now by mutableStateOf(LocalDateTime.of(2026, 12, 31, 23, 59))
    override val uid = "finance-test"
    override val email: String? = null
    override val isAdmin = false
    override val isAnonymous = true
    var fail = false
    var attempts = 0
    var deferCompletion = false

    override fun isCurrent() = true
    override fun save(change: JSONObject.() -> Unit, onSaved: () -> Unit, onFailed: (String) -> Unit) {
        attempts += 1
        if (fail) return onFailed("保存に失敗しました。")
        data = data.copyJson().apply(change)
        if (!deferCompletion) onSaved()
    }

    override fun editBoth(change: (JSONObject, JSONObject) -> Unit) = error("Unexpected edit")
    override fun message(text: String) = Unit
    override fun navigate(page: String) = Unit
    override fun back() = Unit
}
