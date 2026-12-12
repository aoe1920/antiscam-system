# SmartGuard Design System: "Liquid Water" (Bản 6)

> **Trạng thái:** đã chốt hướng thiết kế ngày 12/12/2026, chưa triển khai code.
> **Áp dụng cho:** Web (`web/`, Next.js 14 + Tailwind) và App Android (`mobile/`, Jetpack Compose).
> **Bản mô phỏng tham chiếu:** canvas https://claude.ai/artifact/XYpznA55VCqmLP123mNypQ, hàng "Bản 6".
> - Chuẩn mới nhất: `V6Main` (Web · Tổng quan) và `V6MobileHome` (Mobile · Trang chủ).
> - Làm lại theo tài liệu này: `V6Verify` và `V6MobileCall` (vẫn là phiên bản cũ).

Tài liệu này là **điều kiện trước khi code FE**. Mọi màn hình mới phải dùng đúng vật liệu, thành phần và chuyển động mô tả dưới đây. Khi cần ngoại lệ, ghi bổ sung vào mục 10.

---

## 1. Tinh thần thiết kế

**Một câu:** giao diện như những lớp kính và giọt nước nổi trên mặt hồ yên. Tinh tế, đơn giản, dễ dùng, sang trọng, công nghệ, mềm mại và thư giãn.

Năm nguyên tắc:

1. **Nền là thật, không bị che.** Ảnh hồ sáng (`/images/bg-lake.jpg`, lấy từ bản mẫu Millpond) hiển thị nguyên vẹn. Mọi khối nội dung là kính, nhìn xuyên thấy nền. Không dùng khối màu đặc che nền, trừ các trường hợp ở mục 9.
2. **Không có hình phẳng tô màu.** Mỗi nút và mỗi tab phải có **ít nhất 3 lớp vật liệu**: lớp nền màu, lớp phản chiếu ánh sáng, và lớp viền hoặc bóng tạo độ nổi (xem mục 3).
3. **Hiện điều cần thiết, chạm để xem chi tiết.** Màn hình chính chỉ có con số chính, nhãn và trạng thái. Danh sách, biểu đồ và giải thích nằm trong bảng chi tiết mở ra khi chạm.
4. **Chuyển động như nước.** Chậm, êm, có quán tính, không giật, không nảy gắt. Mỗi chuyển động phải có lý do: phản hồi khi chạm, chỉ hướng, hoặc nhấn vào trạng thái.
5. **Êm dịu, trừ khi nguy hiểm.** Toàn bộ giao diện dịu mắt. Chỉ cảnh báo lừa đảo (đỏ) được phép phá vỡ sự êm đó, nên khi xuất hiện sẽ nổi bật ngay.

---

## 2. Token nền tảng

### 2.1. Màu

| Nhóm | Token | Giá trị | Dùng cho |
| :--- | :--- | :--- | :--- |
| Chữ | `ink-900` | `#0b2a3d` | Chữ chính trên kính sáng |
| | `ink-700` | `#1d4258` | Chữ phụ, nhãn |
| | `ink-on-dark` | `#ffffff` / `rgba(255,255,255,0.82)` | Chữ trên kính tối và giọt nước |
| Nước | `water-300` | `#8ec6df` | Màu nước sáng (nền dự phòng khi ảnh chưa tải là `#7b8fa9`) |
| | `water-600` | `#1c94c9` | Điểm sáng của giọt nước |
| | `water-700` | `#0b5d84` | Màu nhấn chính: nút chính, công tắc bật, đường biểu đồ |
| | `water-900` | `#073a5c` | Đáy giọt nước |
| Navy (mặt tròn số liệu) | `orb-500` / `orb-800` / `orb-950` | `#31549a` / `#14264f` / `#0a1430` | Mặt tròn hiển thị số liệu chính |
| Mức rủi ro | `risk-safe` | `#2f9e6e` (chữ `#14603f`) | An toàn |
| | `risk-caution` | `#e0a21a` (chữ `#6e4700`) | Thận trọng |
| | `risk-high` | `#d86b3a` (chữ `#8a3a14`) | Nguy cơ cao |
| | `risk-critical` | `#d64545` (chữ `#9b1c27`) | Nguy hiểm |
| | (trên kính tối) | `#ff7b7b`, `#ffa774`, `#ffd166`, `#7ee0b0` | Cung tiến độ trên nút tròn tối |

**Quy tắc:**
- **Màu rủi ro chỉ dùng cho mức rủi ro.** Không dùng để trang trí.
- **Không truyền nghĩa chỉ bằng màu.** Luôn kèm chữ hoặc icon.
- **Chữ trên kính đạt tối thiểu 4.5:1.** Nếu nền phía sau quá sáng, tăng độ đục của kính chứ không làm nhạt chữ.

> **Cập nhật 12/12 (sau vòng duyệt 1):**
> - Chữ chính đổi thành **trắng** (`#ffffff`, phụ `rgba(238,248,255,.82)`, mờ `.74`) vì kính chính giờ là kính nước tối (mục 3.1).
> - Thêm **màu nhấn xanh nước sáng** `#8eeaff` → `#6fd9f7`, chữ trên màu nhấn là `#05283b`. Dùng cho nút chính, nút tròn giữa thanh tab và lựa chọn đang bật, giống vai trò màu vàng chanh trong ảnh mẫu tham khảo.
> - Các token `ink-*` ở bảng trên chỉ còn dùng cho bảng chi tiết sáng (nếu có).

### 2.2. Chữ

- **Font (cập nhật 12/12):** hai font, cả hai đều có tiếng Việt.
  - **Fraunces** cho tiêu đề và con số lớn. Đây là serif mềm, bật trục `SOFT 100`, nét 300–400. Font này tạo cảm giác nghệ thuật, sang trọng và mềm như nước.
  - **Plus Jakarta Sans** cho nội dung, nhãn và nút, nét 400–600.
  - Web: tải qua `next/font/google`. Android: dùng `res/font/fraunces_*.ttf` và `plus_jakarta_sans_*.ttf`.
  - Lexend thay bằng hai font này.
- **Thang cỡ chữ:**
  - 11: chú thích
  - 12–13: nhãn
  - 14–15: nội dung
  - 18–22: tiêu đề khối
  - 26–34: tiêu đề trang
  - 38–56: con số chính (nét 300)
- **Nét chữ:** con số lớn dùng **nét 300 (mảnh)**, tiêu đề 400–500, nhãn 400. Không dùng nét 700 trở lên, vì nét đậm phá vỡ sự mềm mại.

### 2.3. Bo góc, khoảng cách, kích thước chạm

- **Bo góc:**
  - Viên thuốc (pill) `999px`.
  - Thẻ lớn `40–52px` (Web), `32–40px` (Mobile).
  - Hàng trong bảng chi tiết `20–24px`.
  - Nút tròn `50%`.
- **Khoảng cách:** bước 4px. Các giá trị hay dùng: 8, 12, 16, 20, 24, 30, 40.
- **Kích thước chạm tối thiểu:** 44×44px trên Web, 48×48dp trên Android.
- **Kích thước nút tròn chỉ số:** 156px (Web), 150dp (Mobile).

### 2.4. Độ mờ và bóng

| Token | Giá trị | Ghi chú |
| :--- | :--- | :--- |
| `blur-glass` | 12px | Kính sáng thường |
| `blur-fab` | 14px | Nút tròn tối |
| `blur-sheet` | 28px | Bảng chi tiết, cần đọc nhiều chữ |
| `shadow-float` | `0 12px 32px rgba(6,40,70,.18)` | Kính sáng |
| `shadow-deep` | `0 24px 46px rgba(6,24,48,.40)` + `0 4px 8px rgba(6,24,48,.22)` | Nút tròn tối: bóng xa và bóng tiếp xúc |

---

## 3. Vật liệu

Đây là phần quan trọng nhất. Mỗi vật liệu là **chồng nhiều lớp**. Đoạn CSS dưới đây là công thức gốc. Khi chuyển sang Tailwind, đặt chúng thành class trong `globals.css` (`@layer components`).

### 3.0. Kính nước (`.glass`): vật liệu chính, cập nhật 12/12

Theo ảnh mẫu tham khảo (thẻ kính tối mang ánh màu của nền ảnh). Đây là vật liệu cho **mọi thẻ, thanh trên và thanh tab**. Chữ trên kính là màu trắng.

```css
.glass {
  position: relative; isolation: isolate;
  background: linear-gradient(170deg, rgb(46 98 130/.44), rgb(12 46 70/.56) 55%, rgb(8 36 56/.64)); /* ánh nước sâu */
  backdrop-filter: blur(26px) saturate(150%);                       /* mờ dày, nền chỉ còn mảng màu */
  border: 1px solid rgb(255 255 255/.18);                           /* viền mảnh */
  box-shadow: inset 0 1px 0 rgb(255 255 255/.26), inset 0 -1px 0 rgb(0 0 0/.14), 0 18px 40px rgb(4 24 40/.24);
  border-radius: 36px;
}
.glass::before { /* ánh sáng mềm đi theo con trỏ: JS cập nhật --mx, --my */
  background: radial-gradient(150% 80% at var(--mx,18%) var(--my,0%), rgb(255 255 255/.2), transparent 58%);
}
.glass::after { /* vân hạt */ background-image: url("/textures/noise.svg"); opacity: .05; }
```

- **Viên viền** (`.out`): nền trắng 7% và viền trắng 30% dày 1.5px. Dùng cho nhãn phụ ("ngày 12/12", "2 giờ trước"), giống các viên "day 87/95" trong ảnh mẫu.
- **Nền ảnh:** phủ lớp chuyển màu nhẹ theo bản mẫu, `rgba(238,243,252,.14)` ở trên, `rgba(255,232,212,.08)` ở 38%, `rgba(104,126,160,.14)` ở 54% và `rgba(38,52,76,.24)` ở dưới, để chữ trắng ngoài thẻ vẫn đọc được.

### 3.1. Kính lỏng sáng (bản cũ, chỉ dùng cho chỗ cần nền sáng)

```css
.glass {
  position: relative; isolation: isolate;
  /* Lớp 1: lớp kính có sắc trắng, đậm ở góc trên trái, nhạt ở giữa */
  background: linear-gradient(135deg, rgb(255 255 255/.46) 0%, rgb(255 255 255/.16) 45%, rgb(255 255 255/.30) 100%);
  /* Lớp 2: làm mờ và tăng bão hoà màu nền phía sau (nước trông trong và xanh hơn) */
  backdrop-filter: blur(12px) saturate(180%) brightness(1.05);
  /* Lớp 3: viền sáng và độ nổi */
  border: 1px solid rgb(255 255 255/.60);
  box-shadow:
    inset 1.5px 1.5px 0 rgb(255 255 255/.95),   /* mép sáng phía nguồn sáng */
    inset -1px -1px 0 rgb(255 255 255/.35),     /* mép phản quang phía đối diện */
    inset 0 0 24px rgb(255 255 255/.20),        /* quầng sáng trong lòng kính */
    0 12px 32px rgb(6 40 70/.18);               /* bóng nổi trên mặt nước */
}
/* Lớp 4: vệt phản chiếu cong ở nửa trên, như ánh sáng trên mặt cong */
.glass::before {
  content: ""; position: absolute; inset: 1px; border-radius: inherit; pointer-events: none;
  background: radial-gradient(120% 60% at 30% 0%, rgb(255 255 255/.55), transparent 55%);
  mix-blend-mode: soft-light;
}
/* Lớp 5: vân hạt rất nhẹ, giúp kính có chất liệu thay vì phẳng nhựa */
.glass::after {
  content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
  background-image: url("/textures/noise.svg");  /* feTurbulence, ô 160px */
  opacity: .05; mix-blend-mode: overlay;
}
```

### 3.2. Kính tối bóng sâu (`.fab`): nút tròn chỉ số

Tham chiếu là các vòng "Tomorrow / Charging / Wake" trong ảnh mẫu. Sáu lớp:

| # | Lớp | Công thức | Tác dụng |
| :---: | :--- | :--- | :--- |
| 1 | Nền màu | `linear-gradient(180deg, rgb(62 86 118/.55), rgb(16 30 52/.75))` | Kính xanh than, đậm dần xuống đáy |
| 2 | Vệt bóng cong | `radial-gradient(120% 70% at 50% 0%, rgb(255 255 255/.42), transparent 60%)` | Vệt sáng hình vòm ở đỉnh, tạo cảm giác bóng |
| 3 | Ánh nước hắt lên | `radial-gradient(60% 30% at 50% 100%, rgb(160 220 255/.30), transparent)` | Ánh xanh hắt lên từ mặt nước ở đáy nút |
| 4 | Nổi khối | `inset 0 2px 1px rgb(255 255 255/.55)`, `inset 0 -16px 30px rgb(0 8 20/.38)` | Mép trên sáng, lòng dưới tối, nhìn như vật thể tròn |
| 5 | Viền | `1px solid rgb(255 255 255/.32)` + `0 0 0 1px rgb(0 20 40/.15)` | Viền kính sắc nét |
| 6 | Bóng | `shadow-deep` | Nổi hẳn khỏi mặt nước |

**Bên trong nút:**
- Vòng vạch chia mảnh: SVG, `stroke-dasharray: 1 5`, trắng 28%.
- Cung tiến độ: nét 3.5px, đầu bo tròn, phát sáng nhẹ `drop-shadow(0 0 6px <màu>)`.
- Bố cục chữ từ trên xuống: nhãn 12px, số lớn 38px nét 300, dòng phụ 11px.

### 3.3. Giọt nước và mặt tròn số liệu (`.drop`, `.orb`)

- **`.orb`:** mặt tròn navy hiển thị số liệu chính của trang.
  - Nền: `radial-gradient(circle at 50% 30%, orb-500, orb-800 58%, orb-950)`.
  - Viền: trắng 6px, kèm một viền xanh `rgb(130 170 255/.7)` mảnh.
  - Quầng sáng ngoài: `0 0 44px rgb(110 160 255/.7)`.
  - Vòng tiến độ trắng 4px nằm trong lòng mặt tròn.
- **`.drop`:** nút chính và nút thả, như một giọt nước.
  - Nền: `radial-gradient(circle at 50% 58%, water-600, water-700 55%, water-900)`.
  - Điểm sáng phản chiếu ở góc trên trái: `radial-gradient(circle at 30% 22%, rgb(255 255 255/.75), transparent 14%)`.
  - Lòng dưới tối: `inset 0 -12px 30px rgb(0 30 60/.35)`.
- **Màu theo mức rủi ro:** ở trang Kiểm chứng, giọt nước đổi màu theo mức rủi ro bằng cách thay 3 điểm màu của gradient, phần điểm sáng giữ nguyên.

### 3.4. Bảng chi tiết (`.sheet`)

- Kính dày hơn để đọc nhiều chữ: `linear-gradient(160deg, rgb(255 255 255/.68), rgb(255 255 255/.44))`, `blur(28px) saturate(170%)`.
- Bên trong là các hàng `.row`: trắng 50%, viền trắng 80%, bo 24px.

### 3.4b. Bộ vật liệu màn Tổng quan (theo bản mẫu đã duyệt, cập nhật 12/12)

Thông số lấy đúng theo file mẫu giao diện người dùng cung cấp. Chỉ lấy vật liệu, không lấy bố cục hay nội dung của mẫu.

| Lớp | Dùng cho | Thông số chính |
|---|---|---|
| `.halo` | Vành sáng dày quanh mặt tròn | nền `radial-gradient(circle at 35% 30%, rgba(255,255,255,.96), rgba(243,247,255,.76) 72%, rgba(226,235,248,.58))`, viền trong sáng `inset 0 2px 4px #fff` |
| `.face` | Mặt tròn navy, cách mép halo 10% | `radial-gradient(circle at 68% 72%, #091024, #101d42 58%, #1d3573 94%)`; bóng trong xanh góc trên trái `inset 6px 4px 15px rgba(126,168,255,.78)`, tối góc dưới phải `inset -8px -10px 20px rgba(4,8,20,.88)`; `::before` là vệt sáng lưỡi liềm |
| `.frost` | Tấm chữ nhật xám mờ gắn sau mặt tròn (bản tin) | `linear-gradient(135deg, rgba(255,255,255,.78), rgba(244,248,255,.62) 52%, rgba(227,236,249,.52))`, `blur(28px) saturate(140%)`, viền `rgba(255,255,255,.72)` |
| `.chip` | Nút sáng nhỏ nổi trên frost (tim, viên ngữ cảnh) | nền trắng 86→72%, `blur(22px)` |
| `.gfab` | Nút tròn chỉ số xám mờ | `rgba(66,82,107,.73)`, `blur(14px) saturate(118%)`, viền `rgba(255,255,255,.14)` |
| `.gpill` + `.gpill-ico` | Viên thao tác nhanh, nút tròn nhỏ | `rgba(34,44,62,.78)`, `blur(16px)`; ô biểu tượng `rgba(20,28,42,.56)` |
| `.switch` | Công tắc trong nút tròn | rãnh `rgba(25,35,52,.72)` 52×28, núm trắng 20px |

Vòng vạch quanh nút tròn: 56 vạch SVG, vạch sáng `rgba(222,234,252,.92)`, vạch tắt `rgba(255,255,255,.08)`.

### 3.5. Giảm trong suốt (bắt buộc)

- **Web:** khi trình duyệt bật `@media (prefers-reduced-transparency: reduce)`, hoặc không hỗ trợ `backdrop-filter` (kiểm tra bằng `@supports not (backdrop-filter: blur(1px))`), thì:
  - `.glass` và `.sheet` chuyển sang `rgb(255 255 255/.92)`.
  - `.fab` chuyển sang `rgb(22 38 62/.94)`.
- **Android API 26–30:** không có làm mờ nền thật, nên dùng nền đặc trắng 85% (kính sáng) hoặc xanh than 90% (kính tối). Chỉ API 31+ mới dùng `RenderEffect` hoặc thư viện Haze.

---

## 4. Thành phần

### 4.1. Thanh điều hướng (tab)

- **Web:** một viên kính `.glass` dạng thuốc, đặt **giữa đáy màn hình**, với 4 tab: Tổng quan · Kiểm chứng · Tố cáo · Quản trị.
- **Mobile:** viên kính nổi ở đáy với 4 tab: Trang chủ · Tra cứu · Lịch sử · Gia đình. Chỉ tab đang chọn hiện chữ, các tab còn lại chỉ có icon.
- **Chỉ báo tab đang chọn** là một **"bọt nước"** riêng, nằm phía sau chữ:
  - Nền trắng 90% → 60%.
  - Mép trên trắng 1px, bóng `0 4px 14px rgb(6 40 70/.2)`.
- **Bọt nước trượt** sang tab mới (xem I4 ở mục 6), chứ không bật tắt đột ngột.
- **Icon:** nét 1.8–2px, cỡ 17–20px. Tab đang chọn dùng icon dạng tô đặc.

### 4.2. Nút bấm

| Loại | Vật liệu | Dùng khi |
| :--- | :--- | :--- |
| **Chính** (cập nhật 12/12) | Viên màu nhấn xanh nước sáng (`#bdf5ff` → `#6fd9f7`), vệt sáng góc trên, chữ `#05283b`, quầng sáng nhấn | Một hành động chính mỗi màn: Phân tích, Gửi tố cáo |
| **Viền** (cập nhật 12/12) | Viên trong suốt, viền trắng 34%, chữ trắng | Đọc tin, Xem tất cả, Huỷ |
| **Nút tròn giữa thanh tab** | Tròn 68px màu nhấn, nhô lên khỏi thanh 26px, viền trắng 35% | Hành động nhanh: Kiểm tra |
| **Chữ** | Không nền, gạch chân khi rê chuột | Liên kết phụ |
| **Icon** | `.glass` hình tròn 44–48px | Chuông, đóng, thêm ảnh |
| **Nguy hiểm** | `.drop` đỏ (`#e0565c` → `#a3202b` → `#5e0e17`) | Chỉ ở màn cảnh báo: Từ chối cuộc gọi |

**Trạng thái của mọi nút:**
- **Rê chuột:** nổi lên 2px, vệt bóng sáng hơn 10%.
- **Nhấn:** thu nhỏ còn 0.97, bóng trong sâu hơn, kèm gợn nước tại điểm chạm.
- **Focus bằng bàn phím:** viền trắng 2px cộng vòng `water-700` 40% dày 4px.
- **Vô hiệu:** độ đục 45%, không có bóng.

### 4.3. Nút tròn chỉ số (FAB)

- **Vật liệu:** `.fab` (mục 3.2).
- **Nội dung:** chỉ gồm nhãn, con số và một dòng phụ. Mọi chi tiết khác nằm trong bảng mở ra khi chạm.
- **Màn hình Tổng quan Web có 5 nút:** Nguy hiểm, Nguy cơ cao, Thận trọng, 14 ngày (đường xu hướng mini), Cảnh báo khu vực (công tắc).

### 4.4. Công tắc

- **Rãnh lõm:** đổ bóng vào trong `inset 0 2px 6px rgb(0 30 60/.25)` để trông như rãnh khoét vào kính.
- **Núm:** một hạt nước trắng có điểm sáng, đổ bóng `0 2px 6px rgb(0 0 0/.25)`.
- **Khi bật:** màu `water-700` lan dần từ trái sang theo núm, như nước tràn vào rãnh.

### 4.5. Ô nhập

- Viên kính `.glass2` (kính dày hơn), bo 40px, không có viền đậm.
- Placeholder màu `ink-700`.
- Nút gửi là `.drop` nằm ở đầu phải.
- Khi được chọn, viền ngoài sáng lên thành `water-700` 35%.

### 4.6. Bảng chi tiết

- **Web:** bảng trượt từ phải, rộng 420px, cách mép 20px, bo 40px.
- **Mobile:** bảng trượt từ dưới lên, có thanh kéo 40×5px, bo 40px, cách mép 8px.
- Lớp phủ phía sau là `rgb(4 24 44/.18–.22)`. Chạm vào lớp phủ thì đóng bảng.
- **Bố cục bảng:** tiêu đề và chú thích, sau đó 3–5 hàng `.row`, cuối cùng là một nút hành động.

---

## 5. Hiện gì, chạm mở gì

| Màn | Luôn hiển thị | Chạm để mở |
| :--- | :--- | :--- |
| **Web · Tổng quan** (một màn hình, không cuộn) | Mặt tròn "lượt kiểm chứng hôm nay"; tin cảnh báo mới nhất (tiêu đề); 5 nút tròn; dòng "Gần nhất" | Danh sách thực thể theo mức; biểu đồ 14 ngày; danh sách tin; hoạt động gần đây |
| **Web · Kiểm chứng** | Ô nhập; giọt điểm số; nhãn mức; một câu kết luận; tối đa 3 viên thực thể hoặc đòn tâm lý | "Vì sao bị trừ điểm" (4 thành phần); "Nếu bạn chuyển tiền" (What-If); "Mạng lưới liên kết" (đồ thị) |
| **Web · Tố cáo** | Biểu mẫu chia **3 bước** (Thực thể → Hình thức và mô tả → Bằng chứng), mỗi bước một thẻ kính | Khiếu nại chính chủ; cảnh báo quanh 3 km |
| **Web · Quản trị** | Hàng nút tròn số liệu; bảng duyệt báo cáo | Chi tiết báo cáo; trọng số; nhật ký |
| **Mobile · Trang chủ** | Mặt tròn "cuộc gọi lạ đã lọc"; công tắc bảo vệ; 4 nút tròn | Bảng dưới: danh sách số theo mức, hoạt động gần đây |
| **Mobile · Cảnh báo cuộc gọi** | Số gọi đến, giọt điểm đỏ, 1 câu lý do, nút Từ chối và Vẫn nghe, nút gọi người thân | Không có. Màn khẩn cấp không giấu thông tin |

---

## 6. Chuyển động "như làn nước"

### 6.1. Token chuyển động

| Token | Giá trị | Dùng cho |
| :--- | :--- | :--- |
| `ease-water` | `cubic-bezier(0.22, 1, 0.36, 1)` | Xuất hiện, mở, di chuyển |
| `ease-swell` | `cubic-bezier(0.45, 0, 0.55, 1)` | Vòng lặp nền (thở, sóng) |
| `dur-tap` | 120ms | Nhấn |
| `dur-quick` | 240ms | Rê chuột, đổi màu |
| `dur-flow` | 420ms | Mở bảng, chuyển trang |
| `dur-tide` | 800–900ms | Đếm số, vẽ cung |
| `spring-soft` (web) | `{ stiffness: 170, damping: 26, mass: 1 }` | Bảng, bọt tab, núm công tắc |
| `spring-drift` (web) | `{ stiffness: 90, damping: 20 }` | Vật thể trôi chậm |
| Compose | `spring(dampingRatio = 0.85f, stiffness = Spring.StiffnessLow)` | Tương đương `spring-soft` |

### 6.2. Chuyển động nền (luôn chạy, rất nhẹ)

| Mã | Tên | Mô tả | Thông số |
| :---: | :--- | :--- | :--- |
| A1 | Mặt nước lăn tăn | Lớp ảnh nền méo nhẹ bằng SVG `feTurbulence` + `feDisplacementMap` | `baseFrequency` dao động 0.006 ↔ 0.009, `scale` 4–6, chu kỳ 18s. Tối đa 30fps, tắt trên máy yếu |
| A2 | Gợn lan từ giọt nước | 3 vòng tròn mảnh lan ra từ tâm giọt nước trong ảnh | Phóng to 0.6 → 1.6, độ đục 0.35 → 0, 6s mỗi vòng, lệch nhau 2s, `mix-blend-mode: soft-light` |
| A3 | Ánh sáng chạy trên kính | Vệt phản chiếu (`::before`) dịch chậm | Vị trí 30% → 40%, 8s, đi rồi quay lại |
| A4 | Mặt tròn thở | Mặt tròn số liệu phóng nhẹ và quầng sáng đậm nhạt | Phóng 1 → 1.015, quầng 0.55 → 0.70, 4.5s, `ease-swell` |

### 6.3. Chuyển động khi tương tác

| Mã | Khi nào | Chuyển động |
| :---: | :--- | :--- |
| I1 | Bấm nút (cập nhật 12/12): **giọt nước rơi vào chậu** | Diễn ra theo 4 nhịp: (1) một giọt nhỏ 12px rơi từ trên xuống đúng điểm bấm trong 200ms (ease-in); (2) khi chạm mặt, một quầng sáng tròn loé rồi tan trong 450ms; (3) **3 vòng sóng** lan ra, cách nhau 120ms, mỗi vòng 780ms (`ease-water`), vòng sau nhỏ hơn vòng trước; (4) nút **nhún** theo nhịp 1 → 0.965 → 1.012 → 0.996 → 1 trong 650ms. Khi bấm bằng bàn phím, giọt rơi vào giữa nút |
| I1b | Rê chuột (cập nhật 12/12): **vệt nước lan** | Mỗi khi con trỏ đi được hơn 12px và đã qua 45ms, sinh một vòng sóng nhỏ 26px tại vị trí đó, phóng to ×3.2 rồi tan trong 950ms. Tối đa 16 vòng cùng lúc trên một phần tử. Ánh sáng trên kính (`::before`) đi theo con trỏ. Không áp dụng trên màn cảm ứng |
| I2 | Nhấn giữ | Thu nhỏ còn 0.97 (nút tròn 0.96) trong 120ms; khi thả, bật về bằng `spring-soft` |
| I3 | Rê chuột (Web) | Nổi lên 2px, bóng to ra, vệt bóng sáng hơn, 240ms |
| I4 | Chuyển tab | Bọt nước trượt sang tab mới bằng `spring-soft`. Giữa đường **kéo giãn ngang 1.08 rồi co lại** như giọt nước chảy (Framer Motion `layoutId`) |
| I5 | Mở bảng chi tiết | **Web:** trượt từ phải 24px vào, mờ dần hiện ra, độ mờ nền tăng 0 → 28px, 420ms. **Mobile:** trượt từ dưới lên bằng spring (stiffness 220, damping 28). Các hàng bên trong hiện lần lượt, cách nhau 40ms. Đóng thì đảo ngược trong 280ms |
| I6 | Số và cung xuất hiện lần đầu | Số đếm lên trong 800ms. Cung tiến độ vẽ dần (`stroke-dashoffset`) trong 900ms, trễ 150ms |
| I7 | Đổi mức rủi ro | Màu giọt điểm chuyển dần trong 600ms. Gợn A2 đổi sang màu của mức mới |
| I8 | Công tắc | Núm trượt bằng `spring-soft`. Màu `water-700` lan theo sau núm 80ms |

### 6.4. Cảnh báo nguy hiểm

- **X1 · Cuộc gọi lừa đảo:**
  - Gợn A2 chuyển sang đỏ, nhịp nhanh hơn (1.6s mỗi vòng).
  - Giọt điểm đỏ "đập" nhẹ (phóng 1 → 1.04, 1.2s).
  - Android rung theo nhịp, đáp ứng FR-1.3.
- **Không nhấp nháy:** dưới 3 lần mỗi giây, không đảo màu toàn màn (an toàn cho người nhạy cảm ánh sáng).

### 6.5. Giảm chuyển động (bắt buộc)

- **Web:** khi bật `@media (prefers-reduced-motion: reduce)`:
  - Tắt A1–A4 và gợn I1.
  - Bảng chỉ mờ dần hiện ra trong 200ms.
  - Không đếm số; cung hiển thị ngay.
  - X1 chỉ còn đổi màu tĩnh.
- **Android:** tôn trọng tuỳ chọn hệ thống "Remove animations" (`ANIMATOR_DURATION_SCALE = 0`).

### 6.6. Ngân sách hiệu năng

- **Kính:** tối đa **3 lớp `backdrop-filter` chồng nhau** trong cùng một vùng nhìn thấy.
- **Thuộc tính được animate:** chỉ `transform` và `opacity`, ngoại trừ A1 (SVG filter, giới hạn 30fps).
- **Tạm dừng:** chuyển động nền dừng khi tab bị ẩn (`visibilitychange`) và khi bảng chi tiết đang mở.
- **`will-change`:** chỉ gắn trong lúc đang animate.
- **Kiểm thử:** trên laptop dùng thuyết trình và một điện thoại Android tầm trung.

---

## 7. Hiện thực

### 7.1. Web (`web/`)

- **Token:** khai báo màu, bo góc, bóng và độ mờ trong `tailwind.config.ts` (`theme.extend`). Vật liệu (`.glass`, `.glass2`, `.fab`, `.orb`, `.drop`, `.sheet`, `.row`) đặt trong `src/app/globals.css`.
- **Chuyển động:** thư viện `motion` (Framer Motion) cho spring, `layoutId` (bọt tab) và `AnimatePresence` (bảng chi tiết). Vòng lặp nền A2–A4 dùng CSS keyframes. A1 dùng SVG filter kèm `requestAnimationFrame` giới hạn 30fps.
- **Ảnh nền:**
  - Dùng `next/image` với `fill`, `priority` và `sizes="100vw"`.
  - Xuất 3 cỡ: 1280, 1920, 2400px (WebP/AVIF), cùng `placeholder="blur"`.
  - Đặt `object-position` sao cho giọt nước nằm dưới thẻ chính.
- **Thành phần đề xuất** (`src/components/water/`): `GlassCard`, `GlassButton`, `DropButton`, `MetricFab`, `TabDock`, `WaterSwitch`, `DetailSheet`, `RippleLayer`, `AmbientWater`.

### 7.2. Android (`mobile/`)

- **Theme:** `ui/theme/WaterTheme.kt` chứa màu, kiểu chữ Lexend và hình dạng.
- **Kính:**
  - API 31+: thư viện **Haze** (`dev.chrisbanes.haze`) hoặc `RenderEffect.createBlurEffect` cho lớp nền phía sau.
  - API 26–30: nền đặc như mục 3.5.
- **Vật liệu:** vẽ các lớp trong `Modifier.drawBehind` (gradient, vệt bóng, viền trong). Bóng dùng `Modifier.shadow(elevation, shape, ambientColor, spotColor)`.
- **Chuyển động:**
  - Gợn khi chạm: một `Indication` tuỳ biến (I1).
  - Spring: `animate*AsState` với `spring(...)`.
  - Vòng lặp nền: `rememberInfiniteTransition` (A2, A4).
  - Bảng chi tiết: `ModalBottomSheet` với nền tuỳ biến.
- **Thành phần đề xuất:** `GlassSurface`, `MetricFab`, `WaterTabBar`, `DropButton`, `WaterSwitch`, `RippleIndication`.

---

## 8. Trợ năng

- **Độ tương phản:**
  - Chữ trên kính sáng: `ink-900` hoặc `ink-700`, đạt ít nhất 4.5:1. Nếu nền sau kính quá sáng, tăng độ đục của kính.
  - Chữ trên kính tối: trắng ≥ 82%.
- **Bàn phím:**
  - Mọi nút tròn chỉ số là thẻ `<button>` thật, có `aria-label` mô tả hành động ("Xem chi tiết nguy hiểm").
  - Bảng chi tiết là dialog: giữ focus bên trong (focus trap), đóng bằng Esc, trả focus về nút đã mở nó.
  - Công tắc dùng `role="switch"` và `aria-checked`.
- **Người lớn tuổi:** chữ nội dung tối thiểu 14px; vùng chạm 48dp trên app; nút Từ chối cuộc gọi 80dp.

---

## 9. Ngoại lệ được phép

1. **Trang Quản trị:** bảng dữ liệu dày nên dùng `.sheet` (kính dày, blur 28px, trắng ~70%) làm nền bảng để chữ rõ. Vẫn giữ nền ảnh và thanh tab kính.
2. **Màn cảnh báo cuộc gọi:** được dùng đỏ đậm và nhịp X1. Đây là màn duy nhất phá vỡ sự êm dịu.
3. **Chế độ giảm trong suốt và máy Android cũ:** dùng nền đặc theo mục 3.5.

---

## 10. Tài nguyên và việc cần làm trước khi code

**Ảnh nền:**
- Ảnh giọt nước trên mặt nước xanh nhạt, bản gốc 3309×2206.
- Đã tải lên canvas, bản 2400px khoảng 500 KB.
- Tệp gốc nằm ở `~/Downloads/ronymichaud-drop-of-water-578897.jpg`. Tên tệp theo quy ước của Pixabay (tác giả ronymichaud, mã 578897), nên nhiều khả năng dùng **Pixabay Content License** (miễn phí, không bắt buộc ghi nguồn). Vẫn cần mở trang ảnh trên Pixabay để xác nhận trước khi đưa vào repo công khai, rồi ghi nguồn vào `web/public/images/CREDITS.md`.
- Trang duyệt vật liệu tương tác: https://claude.ai/artifact/UCgGrBQr95A555wgai2n1t

**Checklist trước khi code:**
- [ ] Xác minh giấy phép ảnh nền; xuất các cỡ 1280 / 1920 / 2400 (Web) và 1440px chiều cao (Android).
- [ ] Tạo `textures/noise.svg` (vân hạt).
- [ ] Khai báo token vào `tailwind.config.ts` và `WaterTheme.kt`.
- [ ] Dựng 9 thành phần Web (mục 7.1) và 6 thành phần Android (mục 7.2), kiểm tra từng trạng thái: thường, rê chuột, nhấn, focus, vô hiệu, giảm chuyển động, giảm trong suốt.
- [ ] Làm lại mô phỏng `V6Verify` và `V6MobileCall` theo tài liệu này để nhóm duyệt.
- [ ] Kiểm thử hiệu năng mục 6.6 trên thiết bị dùng để demo.
- [ ] Báo nhóm về việc đổi phong cách (thư mục `web/` theo SPRINT_GUIDE do Nguyên phụ trách).

**Ghi chú thay đổi:**
- **12/12/2026:** chốt Bản 6 "Liquid Water" thay cho Bản 5 (tối). Trang Tổng quan Web chuyển sang dạng một màn hình; chi tiết mở bằng bảng.
