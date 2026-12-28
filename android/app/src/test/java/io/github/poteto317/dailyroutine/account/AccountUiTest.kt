package io.github.poteto317.dailyroutine.account

import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.test.core.app.ApplicationProvider
import io.github.poteto317.dailyroutine.core.Session
import io.github.poteto317.dailyroutine.ui.DailyTheme
import java.io.IOException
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
class AccountUiTest {
    @get:Rule val ui = createComposeRule()
    private val s = AccountSession()
    private val self = account("me", mapOf("displayName" to "本人", "email" to "me@example.com"), true)
    private val other = account("other", mapOf("displayName" to "相手", "email" to "other@example.com"), false)

    private fun tap(label: String) {
        ui.onNode(hasText(label) and hasClickAction()).performScrollTo().performClick()
    }

    @Test fun revokedGrantDoesNotExposeAccountsOrTryLoading() {
        val guest = AccountSession(admin = false)
        ui.setContent { DailyTheme("dark") { AdminPage(guest, load = { error("No read permitted") }) } }
        ui.onNodeWithText("管理者のみ", substring = true).assertExists()
        ui.onNodeWithText("新規作成").assertDoesNotExist()
    }

    @Test fun selfCanEditOnlyTheNameAndFailurePreservesInput() {
        var updated: AccountChange? = null
        var failing = true
        ui.setContent {
            DailyTheme("light") {
                AdminPage(s, load = { listOf(self) }, commit = {
                    if (failing) throw IOException()
                    updated = it
                })
            }
        }
        ui.onNodeWithText("削除").assertIsNotEnabled()
        ui.onNodeWithText("編集").performClick()
        ui.onNodeWithText("管理者権限").assertIsNotEnabled()
        ui.onNodeWithText("ユーザー名").performTextReplacement("新しい名前")
        ui.onNodeWithText("保存").performClick()
        ui.onNodeWithText("新しい名前").assertExists()
        ui.runOnIdle { assertNull(updated); failing = false }
        ui.onNodeWithText("保存").performClick()
        ui.onNodeWithText("ユーザー名").assertDoesNotExist()
        ui.runOnIdle { assertEquals("新しい名前", (updated as AccountChange.Edit).name) }
    }

    @Test fun deleteNeedsExplicitConsentAndTargetsOnlyTheSelectedAccount() {
        var change: AccountChange? = null
        ui.setContent { DailyTheme("dark") { AdminPage(s, load = { listOf(other) }, commit = { change = it }) } }
        ui.onNodeWithText("削除").performClick()
        ui.onNode(hasText("ログイン情報", substring = true) and hasText(other.email, substring = true))
            .assertExists()
        ui.onNodeWithText("キャンセル").performClick()
        ui.runOnIdle { assertNull(change) }
        ui.onNodeWithText("削除").performClick()
        ui.onNodeWithText("削除する").performClick()
        ui.runOnIdle { assertEquals(other.uid, (change as AccountChange.Delete).uid) }
    }

    @Test fun createValidatesPasswordAndNeverRegistersTwiceWhenSavingTheProfileFailed() {
        var registrations = 0
        var saved: AccountChange.Create? = null
        ui.setContent {
            DailyTheme("light") {
                AdminPage(s, load = { emptyList() }, register = { form, ready ->
                    registrations++
                    ready(AccountChange.Create("new", form.profile()))
                    throw IOException()
                }, commit = { saved = it as AccountChange.Create })
            }
        }
        ui.onNodeWithText("新規作成").performClick()
        ui.onNodeWithText("メールアドレス").performTextInput("new@example.com")
        ui.onNodeWithText("パスワード").performTextInput("123")
        ui.onNodeWithText("作成").performClick()
        ui.runOnIdle { assertEquals(0, registrations) }
        ui.onNodeWithText("パスワード").performTextInput("456")
        ui.onNodeWithText("作成").performClick()
        ui.onNodeWithText("プロフィールを再保存").performClick()
        ui.runOnIdle {
            assertEquals(1, registrations)
            assertEquals("new", saved?.profile?.displayName)
        }
    }

    @Test fun anonymousReportHasNoFormOrFilePicker() {
        ui.setContent { DailyTheme("dark") { ReportScreen(AccountSession(anonymous = true)) } }
        ui.onNodeWithText("匿名ログイン", substring = true).assertExists()
        ui.onNodeWithText("画像を選ぶ").assertDoesNotExist()
        ui.onNodeWithText("報告を送信").assertDoesNotExist()
    }

    @Test fun textOnlyReportDisclosesTheRecipientAndResetsOnlyAfterSuccess() {
        var calls = 0
        ui.setContent {
            DailyTheme("light") {
                ReportPage(s, imagesEnabled = false) { body, images ->
                    assertTrue(images.isEmpty())
                    assertEquals("保存できない", body.description)
                    if (++calls == 1) throw IOException()
                }
            }
        }
        ui.onNodeWithText("画像を選ぶ").assertDoesNotExist()
        ui.onNodeWithText("Anthropic", substring = true).assertExists()
        tap("報告を送信")
        ui.runOnIdle { assertEquals(0, calls) }
        ui.onNodeWithText("報告・問い合わせの内容").performScrollTo().performTextInput("保存できない")
        tap("報告を送信")
        ui.onNodeWithText("保存できない").assertExists()
        tap("報告を送信")
        ui.onNodeWithText("報告を送信しました", substring = true).assertExists()
        ui.onNodeWithText("保存できない").assertDoesNotExist()
        ui.runOnIdle { assertEquals(2, calls) }
    }

    @Test fun enabledImagesDescribeFormatsAndSharingBeforeSelection() {
        ui.setContent { DailyTheme("dark") { ReportPage(s, imagesEnabled = true) { _, _ -> error("No send") } } }
        ui.onNodeWithText("画像を選ぶ").performScrollTo().assertIsEnabled()
        ui.onNodeWithText("PNG・JPEG・WebP・GIF", substring = true).assertExists()
        ui.onNodeWithText("15分", substring = true).assertExists()
    }

    @Test fun readOnlyKeyIsShownOnceAndCannotReappearAfterActivityRecreation() {
        var list = emptyList<ApiKeyInfo>()
        val tester = StateRestorationTester(ui)
        tester.setContent {
            DailyTheme("dark") {
                ApiKeyPage(s, load = { list }, commit = { _, next -> list = listOfNotNull(next) })
            }
        }
        tap("読み取り専用のキーにする")
        tap("キーを発行")
        ui.onNodeWithText("コピー").performClick()
        ui.onNodeWithText("コピーしました", substring = true).assertExists()
        ui.runOnIdle {
            assertTrue(list.single().readOnly)
            val context: Context = ApplicationProvider.getApplicationContext()
            val manager = requireNotNull(context.getSystemService(ClipboardManager::class.java))
            val clip = requireNotNull(manager.primaryClip)
            assertTrue(clip.description.extras.getBoolean(ClipDescription.EXTRA_IS_SENSITIVE))
            assertEquals(list.single().hash, hashApiKey(clip.getItemAt(0).text.toString()))
            manager.clearPrimaryClip()
        }
        tester.emulateSavedInstanceStateRestore()
        ui.onNodeWithText("コピー").assertDoesNotExist()
        ui.onNodeWithText("発行済み", substring = true).assertExists()
        tap("キーを再発行")
        ui.onNodeWithText("キャンセル").performClick()
        ui.runOnIdle { assertTrue(list.single().readOnly) }
        tap("キーを失効")
        ui.onNodeWithText("失効する").performClick()
        ui.onNodeWithText("未発行").assertExists()
        ui.runOnIdle { assertTrue(list.isEmpty()) }
    }

    @Test fun unknownIssuanceRequiresAStateCheckBeforeRetry() {
        ui.setContent {
            DailyTheme("light") {
                ApiKeyPage(s, load = { emptyList() }, commit = { _, _ -> throw IOException() })
            }
        }
        tap("キーを発行")
        ui.onNodeWithText("コピー").assertDoesNotExist()
        ui.onNodeWithText("キーを発行").assertIsNotEnabled()
        tap("状態を更新")
        ui.onNodeWithText("キーを発行").assertIsEnabled()
    }
}

private class AccountSession(admin: Boolean = true, anonymous: Boolean = false) : Session {
    override val uid = "me"
    override val email = "me@example.com"
    override val data = JSONObject()
    override val local = JSONObject()
    override val now: LocalDateTime = LocalDateTime.of(2026, 12, 28, 12, 0)
    override val isAdmin = admin
    override val isAnonymous = anonymous
    override fun isCurrent() = true
    override fun editBoth(change: (JSONObject, JSONObject) -> Unit) = error("Unexpected local write")
    override fun save(change: JSONObject.() -> Unit, onSaved: () -> Unit, onFailed: (String) -> Unit) =
        error("Unexpected sync write")
    override fun message(text: String) = Unit
    override fun navigate(page: String) = Unit
    override fun back() = Unit
}
