package vn.edu.hcmus.smartguard.domain

data class PhoneMeta(
    val formatted: String,
    val kind: String,
    val origin: String,
    val advisory: String? = null
) {
    companion object {
        private val SEPARATORS = Regex("[\\s\\u00A0\\u202F().-]")
        private val INTERNATIONAL = Regex("^\\+(?!84)\\d{7,15}$")
        private val EMERGENCY = Regex("^(111|113|114|115)$")
        private val MINISTRY = Regex("^069\\d{6,8}$")
        private val HOTLINE_1800 = Regex("^1800\\d{4,6}$")
        private val HOTLINE_1900 = Regex("^1900\\d{4,6}$")
        private val BIG_CITY = Regex("^02[48]\\d{8}$")
        private val PROVINCE = Regex("^02\\d{9}$")
        private val TEN_DIGIT_ZERO = Regex("^0\\d{9}$")

        private val LANDLINE_PROVINCES = mapOf(
            "024" to "Hà Nội",
            "028" to "TP. Hồ Chí Minh",
            "0203" to "Quảng Ninh",
            "0204" to "Bắc Giang",
            "0205" to "Lạng Sơn",
            "0206" to "Cao Bằng",
            "0207" to "Tuyên Quang",
            "0208" to "Thái Nguyên",
            "0209" to "Bắc Kạn",
            "0210" to "Phú Thọ",
            "0211" to "Vĩnh Phúc",
            "0212" to "Sơn La",
            "0213" to "Lai Châu",
            "0214" to "Lào Cai",
            "0215" to "Điện Biên",
            "0216" to "Yên Bái",
            "0218" to "Hòa Bình",
            "0219" to "Hà Giang",
            "0220" to "Hải Dương",
            "0221" to "Hưng Yên",
            "0222" to "Bắc Ninh",
            "0225" to "Hải Phòng",
            "0226" to "Hà Nam",
            "0227" to "Thái Bình",
            "0228" to "Nam Định",
            "0229" to "Ninh Bình",
            "0232" to "Quảng Bình",
            "0233" to "Quảng Trị",
            "0234" to "Thừa Thiên Huế",
            "0235" to "Quảng Nam",
            "0236" to "Đà Nẵng",
            "0237" to "Thanh Hóa",
            "0238" to "Nghệ An",
            "0239" to "Hà Tĩnh",
            "0251" to "Đồng Nai",
            "0252" to "Bình Thuận",
            "0254" to "Bà Rịa – Vũng Tàu",
            "0255" to "Quảng Ngãi",
            "0256" to "Bình Định",
            "0257" to "Phú Yên",
            "0258" to "Khánh Hòa",
            "0259" to "Ninh Thuận",
            "0260" to "Kon Tum",
            "0261" to "Đắk Nông",
            "0262" to "Đắk Lắk",
            "0263" to "Lâm Đồng",
            "0269" to "Gia Lai",
            "0270" to "Vĩnh Long",
            "0271" to "Bình Phước",
            "0272" to "Long An",
            "0273" to "Tiền Giang",
            "0274" to "Bình Dương",
            "0275" to "Bến Tre",
            "0276" to "Tây Ninh",
            "0277" to "Đồng Tháp",
            "0290" to "Cà Mau",
            "0291" to "Bạc Liêu",
            "0292" to "Cần Thơ",
            "0293" to "Hậu Giang",
            "0294" to "Trà Vinh",
            "0296" to "An Giang",
            "0297" to "Kiên Giang",
            "0299" to "Sóc Trăng"
        )

        private val MOBILE_CARRIERS = listOf(
            Regex("^(086|096|097|098|03[2-9])") to "Viettel",
            Regex("^(088|091|094|08[1-5])") to "VinaPhone",
            Regex("^(089|090|093|070|07[6-9])") to "MobiFone",
            Regex("^(092|052|056|058)") to "Vietnamobile",
            Regex("^(099|059)") to "Gmobile",
            Regex("^087") to "I-Telecom",
            Regex("^055") to "Wintel"
        )

        private const val ADVISORY_INTERNATIONAL =
            "Cảnh giác cao nếu cuộc gọi quốc tế tự xưng Công an, Tòa án hoặc ngân hàng trong nước."
        private const val ADVISORY_1800 =
            "Tổng đài 1800 thường chỉ tiếp nhận cuộc gọi đến, hiếm khi chủ động gọi ra đòi OTP."
        private const val ADVISORY_MOBILE =
            "SIM di động cá nhân không gắn với địa bàn hành chính; cảnh giác nếu tự xưng trụ sở Công an, Viện kiểm sát hay Tòa án địa phương."

        fun describe(raw: String?): PhoneMeta? {
            val trimmed = raw?.trim().orEmpty()
            if (trimmed.isEmpty()) return null
            if (INTERNATIONAL.matches(trimmed.replace(SEPARATORS, ""))) {
                return PhoneMeta(
                    formatted = trimmed,
                    kind = "Đầu số quốc tế",
                    origin = "Ngoài lãnh thổ Việt Nam",
                    advisory = ADVISORY_INTERNATIONAL
                )
            }
            val normalized = PhoneValidator.normalize(trimmed)
            val formatted = PhoneFormat.format(normalized)
            if (EMERGENCY.matches(normalized)) {
                return PhoneMeta(
                    formatted = normalized,
                    kind = "Số khẩn cấp quốc gia",
                    origin = "Toàn quốc",
                    advisory = null
                )
            }
            if (MINISTRY.matches(normalized)) {
                return PhoneMeta(
                    formatted = formatted,
                    kind = "Cố định chuyên dùng (069)",
                    origin = "Khối cơ quan Công an / Quốc phòng",
                    advisory = null
                )
            }
            if (HOTLINE_1800.matches(normalized)) {
                return PhoneMeta(
                    formatted = formatted,
                    kind = "Tổng đài miễn cước (1800)",
                    origin = "Doanh nghiệp / Tổ chức",
                    advisory = ADVISORY_1800
                )
            }
            if (HOTLINE_1900.matches(normalized)) {
                return PhoneMeta(
                    formatted = formatted,
                    kind = "Tổng đài dịch vụ tính cước (1900)",
                    origin = "Doanh nghiệp / Tổ chức",
                    advisory = null
                )
            }
            if (BIG_CITY.matches(normalized)) {
                val code = normalized.take(3)
                val area = LANDLINE_PROVINCES[code]
                if (area != null) {
                    return PhoneMeta(
                        formatted = formatted,
                        kind = "Điện thoại cố định ($code)",
                        origin = area,
                        advisory = null
                    )
                }
            }
            if (PROVINCE.matches(normalized)) {
                val code = normalized.take(4)
                val area = LANDLINE_PROVINCES[code]
                if (area != null) {
                    return PhoneMeta(
                        formatted = formatted,
                        kind = "Điện thoại cố định ($code)",
                        origin = "Tỉnh $area",
                        advisory = null
                    )
                }
            }
            if (TEN_DIGIT_ZERO.matches(normalized)) {
                val carrier = MOBILE_CARRIERS.firstOrNull { (pattern, _) -> pattern.containsMatchIn(normalized) }?.second
                if (carrier != null) {
                    return PhoneMeta(
                        formatted = formatted,
                        kind = "Thuê bao di động $carrier",
                        origin = "Đầu số ${normalized.take(3)} · Không cố định theo tỉnh/thành",
                        advisory = ADVISORY_MOBILE
                    )
                }
            }
            return null
        }
    }
}
