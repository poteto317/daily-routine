package io.github.poteto317.dailyroutine.core

import java.time.LocalDate
import java.time.LocalDateTime
import org.json.JSONObject

/** 公開中の JSON は読み取り専用。更新は最新の内容をコピーして直列に適用する。 */
interface SessionView {
    val data: JSONObject
    val local: JSONObject
    val now: LocalDateTime
    /** 画面の更新間隔とは独立して、保存・開始を操作した時点の時刻を取得する。 */
    fun actionNow(): LocalDateTime = now
    val today: LocalDate get() = now.toLocalDate()
    val uid: String
    val email: String?
    val isAdmin: Boolean
    val isAnonymous: Boolean
    fun edit(change: JSONObject.() -> Unit) = editBoth { data, _ -> change(data) }
    fun editLocal(change: JSONObject.() -> Unit) = editBoth { _, local -> change(local) }
    fun editBoth(change: (data: JSONObject, local: JSONObject) -> Unit)
    /** 書き込み完了後にだけフォームを閉じる。コールバックは同じセッションの UI スレッドで実行する。 */
    fun save(change: JSONObject.() -> Unit, onSaved: () -> Unit, onFailed: (String) -> Unit)
    /** 非同期に保存する実装は、端末への書き込み完了後に onSaved を実行する。 */
    fun saveLocal(change: JSONObject.() -> Unit, onSaved: () -> Unit, onFailed: (String) -> Unit) {
        if (!isCurrent()) return
        runCatching { editLocal(change) }.fold(
            { if (isCurrent()) onSaved() },
            { if (isCurrent()) onFailed("端末に保存できませんでした。") },
        )
    }
    fun isCurrent(): Boolean
    fun message(text: String)
}

interface Session : SessionView {
    fun navigate(page: String)
    fun back()
}

data class SessionId(val uid: String?, val epoch: Long)

/** 同じアカウントで再ログインしても、旧セッションの応答は受け取らない。 */
class SessionIds {
    @Volatile private var active = SessionId(null, 0)
    @Synchronized fun switch(uid: String?): SessionId =
        SessionId(uid, active.epoch + 1).also { active = it }

    fun matches(id: SessionId) = id == active
}
