package vn.edu.hcmus.smartguard.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PhoneMetaTest {
    @Test
    fun mobileCarriersMatchAllVietnamesePrefixes() {
        val cases = mapOf(
            "0987654321" to ("Viettel" to "098"),
            "0321234567" to ("Viettel" to "032"),
            "0861234567" to ("Viettel" to "086"),
            "0912345678" to ("VinaPhone" to "091"),
            "0812345678" to ("VinaPhone" to "081"),
            "0888123456" to ("VinaPhone" to "088"),
            "0901234567" to ("MobiFone" to "090"),
            "0701234567" to ("MobiFone" to "070"),
            "0791234567" to ("MobiFone" to "079"),
            "0921234567" to ("Vietnamobile" to "092"),
            "0561234567" to ("Vietnamobile" to "056"),
            "0991234567" to ("Gmobile" to "099"),
            "0591234567" to ("Gmobile" to "059"),
            "0871234567" to ("I-Telecom" to "087"),
            "0551234567" to ("Wintel" to "055")
        )
        for ((number, expected) in cases) {
            val (carrier, prefix) = expected
            val meta = PhoneMeta.describe(number)
            assertNotNull("number=$number", meta)
            assertEquals("Thuê bao di động $carrier", meta?.kind)
            assertEquals("Đầu số $prefix · Không cố định theo tỉnh/thành", meta?.origin)
            assertTrue(meta?.advisory.orEmpty().contains("SIM di động cá nhân"))
        }
    }

    @Test
    fun mobileInputAcceptsCountryCodeAndSeparators() {
        val meta = PhoneMeta.describe("+84 987.654-321")
        assertEquals("0987 654 321", meta?.formatted)
        assertEquals("Thuê bao di động Viettel", meta?.kind)
        assertEquals("Đầu số 098 · Không cố định theo tỉnh/thành", meta?.origin)
    }

    @Test
    fun bigCityLandlinesReturnHanoiAndHoChiMinhCity() {
        val hanoi = PhoneMeta.describe("02438251234")
        assertEquals(PhoneMeta("024 3825 1234", "Điện thoại cố định (024)", "Hà Nội", null), hanoi)

        val hcm = PhoneMeta.describe("+84 28 3822 1234")
        assertEquals(PhoneMeta("028 3822 1234", "Điện thoại cố định (028)", "TP. Hồ Chí Minh", null), hcm)
    }

    @Test
    fun provinceLandlinesCoverAllProvincialAreaCodes() {
        val sample = mapOf(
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
        assertEquals(61, sample.size)
        for ((code, province) in sample) {
            val meta = PhoneMeta.describe("${code}3812345")
            assertEquals("code=$code", "$code 381 2345", meta?.formatted)
            assertEquals("code=$code", "Điện thoại cố định ($code)", meta?.kind)
            assertEquals("code=$code", "Tỉnh $province", meta?.origin)
            assertNull("code=$code", meta?.advisory)
        }
    }

    @Test
    fun hotlines1800And1900IncludeExpectedMetadataAndAdvisory() {
        val tollFree = PhoneMeta.describe("1800588822")
        assertEquals("1800 588 822", tollFree?.formatted)
        assertEquals("Tổng đài miễn cước (1800)", tollFree?.kind)
        assertEquals("Doanh nghiệp / Tổ chức", tollFree?.origin)
        assertEquals(
            "Tổng đài 1800 thường chỉ tiếp nhận cuộc gọi đến, hiếm khi chủ động gọi ra đòi OTP.",
            tollFree?.advisory
        )

        val shortTollFree = PhoneMeta.describe("18001090")
        assertEquals("1800 1090", shortTollFree?.formatted)
        assertEquals("Tổng đài miễn cước (1800)", shortTollFree?.kind)

        val paid = PhoneMeta.describe("1900545413")
        assertEquals(
            PhoneMeta("1900 545 413", "Tổng đài dịch vụ tính cước (1900)", "Doanh nghiệp / Tổ chức", null),
            paid
        )
    }

    @Test
    fun ministry069EmergencyAndInternationalNumbersAreRecognized() {
        val ministry = PhoneMeta.describe("0692342593")
        assertEquals(
            PhoneMeta("069 234 2593", "Cố định chuyên dùng (069)", "Khối cơ quan Công an / Quốc phòng", null),
            ministry
        )

        for (code in listOf("111", "113", "114", "115")) {
            assertEquals(PhoneMeta(code, "Số khẩn cấp quốc gia", "Toàn quốc", null), PhoneMeta.describe(code))
        }

        val foreign = PhoneMeta.describe("+1 555 123 4567")
        assertEquals("+1 555 123 4567", foreign?.formatted)
        assertEquals("Đầu số quốc tế", foreign?.kind)
        assertEquals("Ngoài lãnh thổ Việt Nam", foreign?.origin)
        assertTrue(foreign?.advisory.orEmpty().contains("cuộc gọi quốc tế"))
    }

    @Test
    fun unknownOrMalformedNumbersReturnNull() {
        val invalid = listOf(
            null,
            "",
            "   ",
            "0123456789",
            "02001234567",
            "024123456",
            "098765432",
            "09876543210",
            "1800123",
            "19001234567",
            "06912345",
            "+84",
            "+123",
            "abc"
        )
        for (raw in invalid) {
            assertNull("raw=$raw", PhoneMeta.describe(raw))
        }
    }
}
