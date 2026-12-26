package vn.edu.hcmus.smartguard.data.remote

import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import retrofit2.http.Body
import retrofit2.http.Multipart
import retrofit2.http.POST
import retrofit2.http.Part

private val PLAIN_TEXT = "text/plain".toMediaType()

fun plainTextPart(value: String): RequestBody = value.toRequestBody(PLAIN_TEXT)

data class ReportSubmitDto(
    val report_id: String? = null,
    val status: String? = null,
    val message: String? = null
)

class DisputeSubmitPayload(
    val report_id: String,
    val applicant_name: String,
    val applicant_phone: String,
    val citizen_id: String,
    val reason: String
) {
    override fun equals(other: Any?): Boolean {
        if (this === other) return true
        if (other !is DisputeSubmitPayload) return false
        return report_id == other.report_id &&
            applicant_name == other.applicant_name &&
            applicant_phone == other.applicant_phone &&
            citizen_id == other.citizen_id &&
            reason == other.reason
    }

    override fun hashCode(): Int {
        var result = report_id.hashCode()
        result = 31 * result + applicant_name.hashCode()
        result = 31 * result + applicant_phone.hashCode()
        result = 31 * result + citizen_id.hashCode()
        result = 31 * result + reason.hashCode()
        return result
    }

    override fun toString(): String = "DisputeSubmitPayload(report_id=$report_id)"
}

data class DisputeSubmitDto(
    val dispute_id: String? = null,
    val status: String? = null,
    val deadline_at: String? = null
)

interface ReportApi {
    @Multipart
    @POST("reports/submit")
    suspend fun submitReport(
        @Part("entity_type") entityType: RequestBody,
        @Part("entity_value") entityValue: RequestBody,
        @Part("incident_type") incidentType: RequestBody,
        @Part("description") description: RequestBody,
        @Part evidenceImage: MultipartBody.Part
    ): ApiEnvelope<ReportSubmitDto>

    @POST("disputes/submit")
    suspend fun submitDispute(@Body body: DisputeSubmitPayload): ApiEnvelope<DisputeSubmitDto>
}
