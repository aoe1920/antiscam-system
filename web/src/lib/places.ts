import { metersBetween, type LatLng } from "./area";

/** A district or town with the coordinates of its centre, precise to about one kilometre. */
type Place = [name: string, lat: number, lng: number];

export interface Province {
  name: string;
  places: Place[];
}

const NEARBY_METERS = 15_000;

/** The five largest cities come first and list every district. Other provinces list their towns; the map covers the rest. */
export const PROVINCES: Province[] = [
  {
    name: "Hà Nội",
    places: [
      ["Quận Ba Đình", 21.035, 105.815], ["Quận Bắc Từ Liêm", 21.069, 105.762], ["Quận Cầu Giấy", 21.034, 105.79], ["Quận Đống Đa", 21.015, 105.827],
      ["Quận Hà Đông", 20.96, 105.765], ["Quận Hai Bà Trưng", 21.008, 105.855], ["Quận Hoàn Kiếm", 21.029, 105.852],
      ["Quận Hoàng Mai", 20.975, 105.857], ["Quận Long Biên", 21.045, 105.888], ["Quận Nam Từ Liêm", 21.013, 105.763],
      ["Quận Tây Hồ", 21.067, 105.823], ["Quận Thanh Xuân", 20.995, 105.808], ["Huyện Ba Vì", 21.2, 105.425], ["Huyện Chương Mỹ", 20.917, 105.705],
      ["Huyện Đan Phượng", 21.087, 105.67], ["Huyện Đông Anh", 21.14, 105.85], ["Huyện Gia Lâm", 21.025, 105.945],
      ["Huyện Hoài Đức", 21.025, 105.705], ["Huyện Mê Linh", 21.185, 105.715], ["Huyện Mỹ Đức", 20.683, 105.745],
      ["Huyện Phú Xuyên", 20.738, 105.908], ["Huyện Phúc Thọ", 21.105, 105.565], ["Huyện Quốc Oai", 20.99, 105.643],
      ["Huyện Sóc Sơn", 21.258, 105.848], ["Huyện Thạch Thất", 21.053, 105.577], ["Huyện Thanh Oai", 20.855, 105.767],
      ["Huyện Thanh Trì", 20.945, 105.845], ["Huyện Thường Tín", 20.87, 105.86], ["Huyện Ứng Hòa", 20.733, 105.77],
      ["Thị xã Sơn Tây", 21.14, 105.505],
    ],
  },
  {
    name: "TP. Hồ Chí Minh",
    places: [
      ["Quận 1", 10.776, 106.7], ["Quận 3", 10.784, 106.685], ["Quận 4", 10.758, 106.704], ["Quận 5", 10.755, 106.667], ["Quận 6", 10.747, 106.635],
      ["Quận 7", 10.734, 106.722], ["Quận 8", 10.74, 106.665], ["Quận 10", 10.773, 106.668], ["Quận 11", 10.763, 106.65],
      ["Quận 12", 10.867, 106.641], ["Quận Bình Tân", 10.765, 106.603], ["Quận Bình Thạnh", 10.811, 106.709], ["Quận Gò Vấp", 10.838, 106.666],
      ["Quận Phú Nhuận", 10.799, 106.68], ["Quận Tân Bình", 10.801, 106.652], ["Quận Tân Phú", 10.79, 106.628], ["TP Thủ Đức", 10.85, 106.755],
      ["Quận 2 cũ (Thủ Đức)", 10.787, 106.75], ["Quận 9 cũ (Thủ Đức)", 10.842, 106.828], ["Huyện Bình Chánh", 10.687, 106.594],
      ["Huyện Cần Giờ", 10.411, 106.954], ["Huyện Củ Chi", 10.973, 106.493], ["Huyện Hóc Môn", 10.886, 106.592], ["Huyện Nhà Bè", 10.695, 106.74],
    ],
  },
  {
    name: "Đà Nẵng",
    places: [
      ["Quận Cẩm Lệ", 16.018, 108.205], ["Quận Hải Châu", 16.06, 108.22], ["Quận Liên Chiểu", 16.075, 108.15], ["Quận Ngũ Hành Sơn", 16.015, 108.255],
      ["Quận Sơn Trà", 16.085, 108.245], ["Quận Thanh Khê", 16.064, 108.19], ["Huyện Hòa Vang", 15.99, 108.12],
    ],
  },
  {
    name: "Hải Phòng",
    places: [
      ["Quận Dương Kinh", 20.785, 106.715], ["Quận Đồ Sơn", 20.715, 106.78], ["Quận Hải An", 20.83, 106.735], ["Quận Hồng Bàng", 20.865, 106.665],
      ["Quận Kiến An", 20.807, 106.625], ["Quận Lê Chân", 20.843, 106.68], ["Quận Ngô Quyền", 20.855, 106.7], ["Huyện An Dương", 20.865, 106.605],
      ["Huyện An Lão", 20.82, 106.555], ["Huyện Cát Hải", 20.727, 107.048], ["Huyện Kiến Thụy", 20.752, 106.668],
      ["Huyện Thủy Nguyên", 20.918, 106.675], ["Huyện Tiên Lãng", 20.725, 106.553], ["Huyện Vĩnh Bảo", 20.692, 106.48],
    ],
  },
  {
    name: "Cần Thơ",
    places: [
      ["Quận Bình Thủy", 10.068, 105.74], ["Quận Cái Răng", 10.003, 105.76], ["Quận Ninh Kiều", 10.033, 105.77], ["Quận Ô Môn", 10.115, 105.625],
      ["Quận Thốt Nốt", 10.27, 105.535], ["Huyện Cờ Đỏ", 10.095, 105.43], ["Huyện Phong Điền", 9.998, 105.67], ["Huyện Thới Lai", 10.065, 105.56],
      ["Huyện Vĩnh Thạnh", 10.22, 105.4],
    ],
  },
  {
    name: "An Giang",
    places: [
      ["TP Long Xuyên", 10.386, 105.435], ["TP Châu Đốc", 10.705, 105.117], ["Thị xã Tân Châu", 10.8, 105.24],
    ],
  },
  {
    name: "Bà Rịa - Vũng Tàu",
    places: [
      ["TP Vũng Tàu", 10.346, 107.084], ["TP Bà Rịa", 10.496, 107.168], ["TP Phú Mỹ", 10.59, 107.055], ["Huyện Côn Đảo", 8.683, 106.606],
    ],
  },
  {
    name: "Bạc Liêu",
    places: [
      ["TP Bạc Liêu", 9.285, 105.724], ["Thị xã Giá Rai", 9.238, 105.457],
    ],
  },
  {
    name: "Bắc Giang",
    places: [
      ["TP Bắc Giang", 21.273, 106.195], ["Thị xã Việt Yên", 21.273, 106.1],
    ],
  },
  {
    name: "Bắc Kạn",
    places: [
      ["TP Bắc Kạn", 22.147, 105.835],
    ],
  },
  {
    name: "Bắc Ninh",
    places: [
      ["TP Bắc Ninh", 21.186, 106.076], ["TP Từ Sơn", 21.117, 105.96], ["Thị xã Quế Võ", 21.153, 106.15], ["Thị xã Thuận Thành", 21.055, 106.085],
    ],
  },
  {
    name: "Bến Tre",
    places: [
      ["TP Bến Tre", 10.241, 106.376],
    ],
  },
  {
    name: "Bình Dương",
    places: [
      ["TP Thủ Dầu Một", 10.98, 106.652], ["TP Dĩ An", 10.907, 106.77], ["TP Thuận An", 10.925, 106.7], ["TP Tân Uyên", 11.066, 106.798],
      ["TP Bến Cát", 11.155, 106.592],
    ],
  },
  {
    name: "Bình Định",
    places: [
      ["TP Quy Nhơn", 13.776, 109.223], ["Thị xã An Nhơn", 13.887, 109.11], ["Thị xã Hoài Nhơn", 14.433, 109.02],
    ],
  },
  {
    name: "Bình Phước",
    places: [
      ["TP Đồng Xoài", 11.535, 106.892], ["Thị xã Bình Long", 11.65, 106.605], ["Thị xã Phước Long", 11.838, 106.988],
    ],
  },
  {
    name: "Bình Thuận",
    places: [
      ["TP Phan Thiết", 10.933, 108.1], ["Thị xã La Gi", 10.66, 107.772],
    ],
  },
  {
    name: "Cà Mau",
    places: [
      ["TP Cà Mau", 9.177, 105.152],
    ],
  },
  {
    name: "Cao Bằng",
    places: [
      ["TP Cao Bằng", 22.666, 106.258],
    ],
  },
  {
    name: "Đắk Lắk",
    places: [
      ["TP Buôn Ma Thuột", 12.667, 108.038], ["Thị xã Buôn Hồ", 12.92, 108.268],
    ],
  },
  {
    name: "Đắk Nông",
    places: [
      ["TP Gia Nghĩa", 12.004, 107.688],
    ],
  },
  {
    name: "Điện Biên",
    places: [
      ["TP Điện Biên Phủ", 21.386, 103.017], ["Thị xã Mường Lay", 22.067, 103.153],
    ],
  },
  {
    name: "Đồng Nai",
    places: [
      ["TP Biên Hòa", 10.951, 106.83], ["TP Long Khánh", 10.93, 107.243], ["Huyện Long Thành", 10.793, 106.95], ["Huyện Nhơn Trạch", 10.7, 106.885],
      ["Huyện Trảng Bom", 10.953, 107.005],
    ],
  },
  {
    name: "Đồng Tháp",
    places: [
      ["TP Cao Lãnh", 10.46, 105.633], ["TP Sa Đéc", 10.291, 105.757], ["TP Hồng Ngự", 10.808, 105.342],
    ],
  },
  {
    name: "Gia Lai",
    places: [
      ["TP Pleiku", 13.983, 108], ["Thị xã An Khê", 13.953, 108.655], ["Thị xã Ayun Pa", 13.395, 108.441],
    ],
  },
  {
    name: "Hà Giang",
    places: [
      ["TP Hà Giang", 22.823, 104.984],
    ],
  },
  {
    name: "Hà Nam",
    places: [
      ["TP Phủ Lý", 20.541, 105.914], ["Thị xã Duy Tiên", 20.64, 105.96],
    ],
  },
  {
    name: "Hà Tĩnh",
    places: [
      ["TP Hà Tĩnh", 18.343, 105.906], ["Thị xã Hồng Lĩnh", 18.53, 105.705], ["Thị xã Kỳ Anh", 18.07, 106.3],
    ],
  },
  {
    name: "Hải Dương",
    places: [
      ["TP Hải Dương", 20.94, 106.331], ["TP Chí Linh", 21.133, 106.383], ["Thị xã Kinh Môn", 20.998, 106.51],
    ],
  },
  {
    name: "Hậu Giang",
    places: [
      ["TP Vị Thanh", 9.784, 105.47], ["TP Ngã Bảy", 9.817, 105.82], ["Thị xã Long Mỹ", 9.682, 105.57],
    ],
  },
  {
    name: "Hòa Bình",
    places: [
      ["TP Hòa Bình", 20.817, 105.338],
    ],
  },
  {
    name: "Hưng Yên",
    places: [
      ["TP Hưng Yên", 20.646, 106.051], ["Thị xã Mỹ Hào", 20.935, 106.06],
    ],
  },
  {
    name: "Khánh Hòa",
    places: [
      ["TP Nha Trang", 12.245, 109.194], ["TP Cam Ranh", 11.92, 109.15], ["Thị xã Ninh Hòa", 12.49, 109.125],
    ],
  },
  {
    name: "Kiên Giang",
    places: [
      ["TP Rạch Giá", 10.012, 105.081], ["TP Hà Tiên", 10.383, 104.488], ["TP Phú Quốc", 10.217, 103.96],
    ],
  },
  {
    name: "Kon Tum",
    places: [
      ["TP Kon Tum", 14.35, 108],
    ],
  },
  {
    name: "Lai Châu",
    places: [
      ["TP Lai Châu", 22.396, 103.47],
    ],
  },
  {
    name: "Lạng Sơn",
    places: [
      ["TP Lạng Sơn", 21.853, 106.761],
    ],
  },
  {
    name: "Lào Cai",
    places: [
      ["TP Lào Cai", 22.486, 103.975], ["Thị xã Sa Pa", 22.336, 103.843],
    ],
  },
  {
    name: "Lâm Đồng",
    places: [
      ["TP Đà Lạt", 11.94, 108.458], ["TP Bảo Lộc", 11.548, 107.808],
    ],
  },
  {
    name: "Long An",
    places: [
      ["TP Tân An", 10.536, 106.413], ["Thị xã Kiến Tường", 10.776, 105.93], ["Huyện Bến Lức", 10.637, 106.487], ["Huyện Đức Hòa", 10.883, 106.4],
    ],
  },
  {
    name: "Nam Định",
    places: [
      ["TP Nam Định", 20.434, 106.177],
    ],
  },
  {
    name: "Nghệ An",
    places: [
      ["TP Vinh", 18.673, 105.692], ["Thị xã Cửa Lò", 18.817, 105.717], ["Thị xã Hoàng Mai", 19.265, 105.715], ["Thị xã Thái Hòa", 19.325, 105.437],
    ],
  },
  {
    name: "Ninh Bình",
    places: [
      ["TP Ninh Bình", 20.254, 105.975], ["TP Tam Điệp", 20.155, 105.918],
    ],
  },
  {
    name: "Ninh Thuận",
    places: [
      ["TP Phan Rang - Tháp Chàm", 11.565, 108.988],
    ],
  },
  {
    name: "Phú Thọ",
    places: [
      ["TP Việt Trì", 21.322, 105.402], ["Thị xã Phú Thọ", 21.4, 105.225],
    ],
  },
  {
    name: "Phú Yên",
    places: [
      ["TP Tuy Hòa", 13.095, 109.32], ["Thị xã Đông Hòa", 12.98, 109.33], ["Thị xã Sông Cầu", 13.458, 109.223],
    ],
  },
  {
    name: "Quảng Bình",
    places: [
      ["TP Đồng Hới", 17.468, 106.622], ["Thị xã Ba Đồn", 17.755, 106.423],
    ],
  },
  {
    name: "Quảng Nam",
    places: [
      ["TP Tam Kỳ", 15.573, 108.474], ["TP Hội An", 15.88, 108.338], ["Thị xã Điện Bàn", 15.89, 108.25],
    ],
  },
  {
    name: "Quảng Ngãi",
    places: [
      ["TP Quảng Ngãi", 15.12, 108.792], ["Thị xã Đức Phổ", 14.81, 108.96], ["Huyện Lý Sơn", 15.38, 109.117],
    ],
  },
  {
    name: "Quảng Ninh",
    places: [
      ["TP Hạ Long", 20.951, 107.08], ["TP Cẩm Phả", 21.01, 107.29], ["TP Đông Triều", 21.083, 106.512], ["TP Móng Cái", 21.524, 107.966],
      ["TP Uông Bí", 21.035, 106.77],
    ],
  },
  {
    name: "Quảng Trị",
    places: [
      ["TP Đông Hà", 16.816, 107.1], ["Thị xã Quảng Trị", 16.742, 107.185],
    ],
  },
  {
    name: "Sóc Trăng",
    places: [
      ["TP Sóc Trăng", 9.603, 105.974], ["Thị xã Ngã Năm", 9.566, 105.597], ["Thị xã Vĩnh Châu", 9.325, 105.98],
    ],
  },
  {
    name: "Sơn La",
    places: [
      ["TP Sơn La", 21.327, 103.914], ["Thị xã Mộc Châu", 20.84, 104.66],
    ],
  },
  {
    name: "Tây Ninh",
    places: [
      ["TP Tây Ninh", 11.31, 106.098], ["Thị xã Hòa Thành", 11.283, 106.13], ["Thị xã Trảng Bàng", 11.033, 106.358],
    ],
  },
  {
    name: "Thái Bình",
    places: [
      ["TP Thái Bình", 20.446, 106.336],
    ],
  },
  {
    name: "Thái Nguyên",
    places: [
      ["TP Thái Nguyên", 21.594, 105.848], ["TP Phổ Yên", 21.415, 105.873], ["TP Sông Công", 21.475, 105.848],
    ],
  },
  {
    name: "Thanh Hóa",
    places: [
      ["TP Thanh Hóa", 19.807, 105.776], ["TP Sầm Sơn", 19.74, 105.9], ["Thị xã Bỉm Sơn", 20.078, 105.86], ["Thị xã Nghi Sơn", 19.43, 105.77],
    ],
  },
  {
    name: "Thừa Thiên Huế",
    places: [
      ["TP Huế", 16.463, 107.59], ["Thị xã Hương Thủy", 16.4, 107.687], ["Thị xã Hương Trà", 16.52, 107.47],
    ],
  },
  {
    name: "Tiền Giang",
    places: [
      ["TP Mỹ Tho", 10.36, 106.36], ["TP Gò Công", 10.365, 106.665], ["Thị xã Cai Lậy", 10.405, 106.118],
    ],
  },
  {
    name: "Trà Vinh",
    places: [
      ["TP Trà Vinh", 9.934, 106.345], ["Thị xã Duyên Hải", 9.64, 106.49],
    ],
  },
  {
    name: "Tuyên Quang",
    places: [
      ["TP Tuyên Quang", 21.823, 105.214],
    ],
  },
  {
    name: "Vĩnh Long",
    places: [
      ["TP Vĩnh Long", 10.254, 105.972], ["Thị xã Bình Minh", 10.07, 105.823],
    ],
  },
  {
    name: "Vĩnh Phúc",
    places: [
      ["TP Vĩnh Yên", 21.309, 105.605], ["TP Phúc Yên", 21.237, 105.705],
    ],
  },
  {
    name: "Yên Bái",
    places: [
      ["TP Yên Bái", 21.705, 104.875], ["Thị xã Nghĩa Lộ", 21.605, 104.51],
    ],
  },
];

export function nearestPlace(at: LatLng): string | null {
  let best: { name: string; meters: number } | null = null;
  for (const p of PROVINCES) {
    for (const [name, lat, lng] of p.places) {
      const meters = metersBetween(at, { lat, lng });
      if (!best || meters < best.meters) best = { name: `${name}, ${p.name}`, meters };
    }
  }
  return best && best.meters <= NEARBY_METERS ? best.name : null;
}

export function describePlace(at: LatLng): string {
  const near = nearestPlace(at);
  return near ? `Gần ${near}` : `Vĩ độ ${at.lat.toFixed(3)}, kinh độ ${at.lng.toFixed(3)}`;
}
