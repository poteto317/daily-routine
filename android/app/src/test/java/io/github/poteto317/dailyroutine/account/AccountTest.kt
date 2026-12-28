package io.github.poteto317.dailyroutine.account

import java.net.SocketTimeoutException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withTimeout
import org.junit.Assert.*
import org.junit.Test

class AccountTest {
    private val owner = account("self", mapOf("displayName" to "自分"), true)
    private val member = account("other", mapOf("isAdmin" to true, "email" to "user@example.com"), false)

    @Test fun profileFlagsNeverGrantAccessAndLegacyRecordsAreStillListed() {
        val profiles = mapOf(
            "legacy" to mapOf("isAdmin" to true, "email" to 1),
            "first" to mapOf("createdAt" to "2026-11-01", "isTestUser" to true),
            "recent" to mapOf("createdAt" to "2026-12-01", "isAnonymous" to true),
        )
        val result = accounts(profiles, setOf("first"))
        assertEquals(listOf("recent", "first", "legacy"), result.map { it.uid })
        assertEquals(listOf(false, true, false), result.map { it.admin })
        assertEquals(listOf("匿名", "テスト", "通常"), result.map { it.type })
        assertEquals("", result.last().email)
    }

    @Test fun creationUsesAnEmptyGrantAndNeverPersistsThePassword() {
        val form = Registration("a@example.com", "secret", "", true)
        assertNull(form.problem())
        assertFalse(form.toString().contains("secret"))
        val plan = AccountChange.Create("new", form.profile()).plan("self", true, null, "now")
        assertEquals(
            mapOf("email" to "a@example.com", "displayName" to "a", "isAdmin" to false,
                "isAnonymous" to false, "isTestUser" to false, "createdAt" to "now", "updatedAt" to "now"),
            plan.fields,
        )
        assertEquals(GrantChange.ADD, plan.grant)
        assertNotNull(Registration("bad", "abcdef", "", false).problem())
        assertNotNull(Registration("b@example.com", "12345", "", false).problem())
    }

    @Test fun selfEditOnlyWritesTheNameAndDate() {
        val change = AccountChange.Edit(owner, "名前", true)
        val plan = change.plan("self", true, owner, "edited")
        assertEquals(mapOf("displayName" to "名前", "updatedAt" to "edited"), plan.fields)
        assertEquals(GrantChange.KEEP, plan.grant)
        assertThrows(AccountProblem::class.java) {
            AccountChange.Edit(owner, "名前", false).plan("self", true, owner, "edited")
        }
        assertThrows(AccountProblem::class.java) {
            AccountChange.Delete(owner).plan("self", true, owner, "edited")
        }
    }

    @Test fun mutationNeedsCurrentGrantAndUnchangedTarget() {
        val change = AccountChange.Edit(member, "名前", true)
        assertThrows(AccountProblem::class.java) { change.plan("self", false, member, "edited") }
        assertThrows(AccountProblem::class.java) { change.plan("self", true, null, "edited") }
        assertThrows(AccountProblem::class.java) {
            change.plan("self", true, member.copy(displayName = "別の編集"), "edited")
        }
        assertThrows(AccountProblem::class.java) {
            AccountChange.Delete(member).plan("self", true, member.copy(admin = true), "edited")
        }
        assertEquals(GrantChange.ADD, change.plan("self", true, member, "edited").grant)
        val granted = member.copy(admin = true)
        val demote = AccountChange.Edit(granted, "新", false)
        assertEquals(GrantChange.REMOVE, demote.plan("self", true, granted, "edited").grant)
        val delete = AccountChange.Delete(granted).plan("self", true, granted, "edited")
        assertNull(delete.fields)
        assertEquals(GrantChange.REMOVE, delete.grant)
    }

    @Test fun aPreviousSessionCannotCommitOrReceiveResults() = runTest {
        var active = true
        var written = false
        val failure = runCatching {
            accountRequest({ active }) { guard ->
                active = false
                guard()
                written = true
            }
        }.exceptionOrNull()
        assertTrue(failure is CancellationException)
        assertFalse(written)
        active = true
        val late = runCatching { accountRequest({ active }) { active = false; "古い結果" } }
        assertTrue(late.exceptionOrNull() is CancellationException)
    }

    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    @Test fun thirtySecondTimeoutAlsoStopsTransactionCallbacks() = runTest {
        lateinit var beforeCommit: () -> Unit
        val failure = runCatching {
            accountRequest({ true }) { guard ->
                beforeCommit = guard
                delay(30_001)
            }
        }.exceptionOrNull()
        assertTrue(failure is SocketTimeoutException)
        assertEquals(30_000L, testScheduler.currentTime)
        assertThrows(CancellationException::class.java) { beforeCommit() }
    }

    @Test fun nestedCloudTimeoutIsReportedAndDoesNotActLikeNavigation() = runTest {
        val failure = runCatching {
            accountRequest({ true }) { withTimeout(500L) { delay(1_000L) } }
        }.exceptionOrNull()
        assertTrue(failure is SocketTimeoutException)
    }
}
