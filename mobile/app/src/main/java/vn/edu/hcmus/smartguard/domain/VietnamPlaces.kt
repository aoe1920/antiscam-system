package vn.edu.hcmus.smartguard.domain

data class NamedPlace(val label: String, val coords: LatLng)

object VietnamPlaces {
    val COMMON = listOf(
        NamedPlace("TP.HCM — Q.1", LatLng(10.7769, 106.7009)),
        NamedPlace("TP.HCM — Q.5", LatLng(10.7626, 106.6822)),
        NamedPlace("TP.HCM — Thủ Đức", LatLng(10.8494, 106.7537)),
        NamedPlace("Hà Nội — Hoàn Kiếm", LatLng(21.0285, 105.8542)),
        NamedPlace("Hà Nội — Cầu Giấy", LatLng(21.0362, 105.7906)),
        NamedPlace("Đà Nẵng — Hải Châu", LatLng(16.0544, 108.2022)),
        NamedPlace("Cần Thơ — Ninh Kiều", LatLng(10.0452, 105.7469))
    )
}
