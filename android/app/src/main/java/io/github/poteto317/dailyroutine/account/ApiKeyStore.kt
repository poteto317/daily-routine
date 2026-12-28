package io.github.poteto317.dailyroutine.account

import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import io.github.poteto317.dailyroutine.core.Session

private suspend fun FirebaseFirestore.keysFor(uid: String, guard: () -> Unit) =
    collection("apiKeys").whereEqualTo("uid", uid).fromServer(guard)
        .map { apiKeyInfo(uid, it.id, requireNotNull(it.data)) }
        .sortedByDescending { it.created }

internal suspend fun Session.loadKeys() = accountRequest(::isCurrent) { guard ->
    FirebaseFirestore.getInstance().keysFor(uid, guard)
}

internal suspend fun Session.updateKeys(confirmed: List<ApiKeyInfo>, next: ApiKeyInfo?) =
    accountRequest(::isCurrent) { guard ->
        val db = FirebaseFirestore.getInstance()
        val keys = db.collection("apiKeys")
        changeKeys(confirmed, next, { db.keysFor(uid, guard) }) { hashes, replacement ->
            db.writeOnce(guard) { tx ->
                if (replacement != null) {
                    tx.set(keys.document(replacement.hash), replacement.fields(uid, FieldValue.serverTimestamp()))
                }
                // 削除時の所有者確認はルールで行う。消えていたキーが1件でもあれば全体が拒否される。
                hashes.forEach { tx.delete(keys.document(it)) }
            }
        }
    }
