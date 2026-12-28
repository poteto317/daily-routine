package io.github.poteto317.dailyroutine.account

internal data class Account(
    val uid: String,
    val email: String,
    val displayName: String,
    val admin: Boolean,
    val anonymous: Boolean,
    val testUser: Boolean,
    val created: String,
    val updated: String,
) {
    val type get() = when {
        anonymous -> "匿名"
        testUser -> "テスト"
        else -> "通常"
    }
}

internal fun account(uid: String, data: Map<String, Any?>, hasGrant: Boolean) = Account(
    uid, data["email"] as? String ?: "", data["displayName"] as? String ?: "", hasGrant,
    data["isAnonymous"] == true, data["isTestUser"] == true,
    data["createdAt"] as? String ?: "", data["updatedAt"] as? String ?: "",
)

// createdAt がない旧プロフィールを orderBy で除外しない。旧 isAdmin は認可に使わない。
internal fun accounts(profiles: Map<String, Map<String, Any?>>, grants: Set<String>) =
    profiles.map { (uid, data) -> account(uid, data, uid in grants) }.sortedByDescending { it.created }

internal class Registration(
    val email: String, val password: String, private val displayName: String, private val admin: Boolean,
) {
    fun problem(): String? = when {
        !Regex("""[^@\s]+@[^@\s]+""").matches(email) -> "メールアドレスの形式を確認してください。"
        password.length < 6 -> "パスワードは6文字以上で入力してください。"
        else -> null
    }

    fun profile() = NewProfile(email, displayName.ifBlank { email.substringBefore('@') }, admin)
}

internal data class NewProfile(val email: String, val displayName: String, val admin: Boolean)
internal enum class GrantChange { ADD, REMOVE, KEEP }
internal class ProfileWrite(val fields: Map<String, Any>?, val grant: GrantChange)

/** 一覧に表示したユーザーと権限を、書き込みと同じトランザクションで読み直す。 */
internal sealed class AccountChange(val uid: String, private val expected: Account?) {
    class Create(uid: String, val profile: NewProfile) : AccountChange(uid, null)
    class Edit(target: Account, val name: String, val admin: Boolean) : AccountChange(target.uid, target)
    class Delete(target: Account) : AccountChange(target.uid, target)

    fun plan(actor: String, granted: Boolean, current: Account?, now: String): ProfileWrite {
        if (!granted || actor.isBlank()) throw AccountProblem("管理者権限を確認できませんでした。")
        if (current != expected) throw AccountProblem("登録内容が変更されました。一覧を更新して確認してください。")
        if (actor == uid && (this !is Edit || admin != current?.admin)) {
            throw AccountProblem("自分の削除や管理者権限の変更はできません。")
        }
        return when (this) {
            is Create -> ProfileWrite(
                mapOf(
                    "email" to profile.email, "displayName" to profile.displayName,
                    "isAdmin" to false, "isAnonymous" to false, "isTestUser" to false,
                    "createdAt" to now, "updatedAt" to now,
                ),
                if (profile.admin) GrantChange.ADD else GrantChange.KEEP,
            )
            is Edit -> ProfileWrite(
                mapOf("displayName" to name, "updatedAt" to now),
                when {
                    current?.admin == admin -> GrantChange.KEEP
                    admin -> GrantChange.ADD
                    else -> GrantChange.REMOVE
                },
            )
            is Delete -> ProfileWrite(null, GrantChange.REMOVE)
        }
    }
}
