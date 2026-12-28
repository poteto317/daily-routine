package io.github.poteto317.dailyroutine.account

import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.Source
import com.google.firebase.firestore.Transaction
import com.google.firebase.firestore.TransactionOptions
import java.net.SocketTimeoutException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeoutOrNull

/** 画面には自分で定義したメッセージだけを出す。Firebase の詳細や入力値は出さない。 */
internal class AccountProblem(message: String) : Exception(message)

internal suspend fun <T> accountRequest(
    isCurrent: () -> Boolean,
    block: suspend (guard: () -> Unit) -> T,
): T {
    val completed = withTimeoutOrNull(30_000L) {
        val context = currentCoroutineContext()
        val guard = {
            context.ensureActive()
            if (!isCurrent()) throw CancellationException("ログイン状態が変わりました。")
        }
        guard()
        val value = try {
            block(guard)
        } catch (_: TimeoutCancellationException) {
            // callable 側の期限が先に来た場合も、画面離脱による中断とは区別して通知する。
            guard()
            throw SocketTimeoutException()
        }
        guard()
        Result.success(value)
    } ?: throw SocketTimeoutException()
    return completed.getOrThrow()
}

internal suspend fun Query.fromServer(guard: () -> Unit): List<DocumentSnapshot> {
    guard()
    val result = get(Source.SERVER).await()
    guard()
    check(!result.metadata.isFromCache && !result.metadata.hasPendingWrites())
    return result.documents
}

/** Task.await のキャンセルで停止しない SDK 内でも、書き込み確定の直前に確認する。 */
internal suspend fun FirebaseFirestore.writeOnce(guard: () -> Unit, write: (Transaction) -> Unit) {
    guard()
    val options = TransactionOptions.Builder().setMaxAttempts(1).build()
    runTransaction(options) { tx ->
        guard()
        write(tx)
        guard()
    }.await()
    guard()
}
