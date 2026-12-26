package vn.edu.hcmus.smartguard.domain

import java.io.IOException
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response

class GuardianOutcomeTest {
    private fun http(status: Int, body: String) = HttpException(Response.error<Any>(status, body.toResponseBody()))

    @Test
    fun eachServerAnswerHasItsOwnExplanation() {
        val cases = mapOf(
            """{"detail":{"code":"SELF_GUARDIAN_NOT_ALLOWED","message":"m"}}""" to GuardianOutcome.SELF,
            """{"detail":{"code": "DUPLICATE_GUARDIAN_LINK"}}""" to GuardianOutcome.DUPLICATE,
            """{"error":{"code":"GUARDIAN_LINK_NOT_FOUND"}}""" to GuardianOutcome.NOT_FOUND,
            """{"detail":{"code":"INVALID_PHONE_NUMBER"}}""" to GuardianOutcome.INVALID_PHONE,
            """{"detail":{"code":"SOMETHING_NEW"}}""" to GuardianOutcome.REJECTED,
            "" to GuardianOutcome.REJECTED,
            "<html>" to GuardianOutcome.REJECTED
        )
        for ((body, message) in cases) assertEquals("body=$body", message, GuardianOutcome.fromError(http(400, body)))
    }

    @Test
    fun anythingElseIsAConnectionProblem() {
        for (error in listOf(IOException(), IllegalStateException())) assertEquals(GuardianOutcome.NETWORK, GuardianOutcome.fromError(error))
    }
}
