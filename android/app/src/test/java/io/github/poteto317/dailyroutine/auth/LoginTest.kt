package io.github.poteto317.dailyroutine.auth

import org.junit.Assert.*
import org.junit.Test

class LoginTest {
    @Test fun credentialsHaveWebValidationAndPasswordsStayPrivate() {
        assertNotNull(Credentials("x", "123456", false).problem())
        assertNotNull(Credentials("one@example.com", "12345", true).problem())
        val model = Credentials("one@example.com", "abcdef", true)
        assertNull(model.problem())
        assertFalse(model.toString().contains("abcdef"))
    }

    @Test fun accountCreationNeverDerivesGrantsFromEmail() {
        val fields = User("a", "owner@example.com", false).registration("now")
        assertEquals("owner", fields["displayName"])
        assertEquals(false, fields["isAdmin"])
        assertEquals("now", fields["updatedAt"])
        assertEquals("", User("b", null, true).registration("now")["email"])
        assertEquals("匿名ユーザー", User("b", null, true).registration("now")["displayName"])
    }

    @Test fun loginErrorsDoNotLeakTheBackendResponse() {
        assertTrue(errorText("ERROR_WEAK_PASSWORD").contains("6"))
        assertTrue(errorText("ERROR_EMAIL_ALREADY_IN_USE").contains("既に"))
        assertFalse(errorText("private detail").contains("private"))
    }
}
