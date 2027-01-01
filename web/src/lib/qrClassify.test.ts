import { describe, expect, it } from "vitest";
import { QR_MAX_LENGTH, classifyQr } from "./qrClassify";

describe("classifyQr", () => {
  it("nhận diện mã VietQR chuẩn EMVCo và bỏ khoảng trắng", () => {
    expect(classifyQr(" 000201 01021238570010A000000727 ")).toEqual({
      kind: "vietqr",
      value: "00020101021238570010A000000727",
    });
  });

  it("nhận diện đường dẫn ảnh vietqr.io là VietQR", () => {
    expect(classifyQr("https://img.vietqr.io/image/970422-190000000123-compact.png?amount=50000")).toEqual({
      kind: "vietqr",
      value: "https://img.vietqr.io/image/970422-190000000123-compact.png?amount=50000",
    });
    expect(classifyQr("http://vietqr.io/image/970436-190000000456")).toEqual({
      kind: "vietqr",
      value: "http://vietqr.io/image/970436-190000000456",
    });
  });

  it("nhận diện lời mời nhóm Zalo, Telegram, Messenger và có cảnh báo nhóm lạ", () => {
    const zalo = classifyQr("https://zalo.me/g/abc123");
    expect(zalo.kind).toBe("group_invite");
    expect(zalo.platform).toBe("zalo");
    expect(zalo.value).toBe("https://zalo.me/g/abc123");
    expect(zalo.warning).toMatch(/Zalo/);
    expect(zalo.warning).toMatch(/nhóm lạ/);

    const zaloBare = classifyQr("zalo.me/g/xyz789");
    expect(zaloBare.kind).toBe("group_invite");
    expect(zaloBare.platform).toBe("zalo");
    expect(zaloBare.value).toBe("https://zalo.me/g/xyz789");

    for (const url of [
      "https://t.me/+AbC123",
      "t.me/joinchat/AbC123",
      "https://telegram.me/+XyZ99",
      "telegram.me/joinchat/XyZ99",
    ]) {
      const r = classifyQr(url);
      expect(r.kind).toBe("group_invite");
      expect(r.platform).toBe("telegram");
      expect(r.warning).toMatch(/Telegram/);
      expect(r.warning).toMatch(/nhóm lạ/);
    }

    const msg = classifyQr("m.me/j/AbC123");
    expect(msg.kind).toBe("group_invite");
    expect(msg.platform).toBe("messenger");
    expect(msg.value).toBe("https://m.me/j/AbC123");
    expect(msg.warning).toMatch(/Messenger/);
  });

  it("tên miền giả chứa đường dẫn zalo.me/g/ vẫn được xếp là đường dẫn thường để kiểm tra lừa đảo", () => {
    const spoof = classifyQr("https://fake-example.top/zalo.me/g/abc123");
    expect(spoof).toEqual({
      kind: "link",
      value: "https://fake-example.top/zalo.me/g/abc123",
    });
  });

  it("nhận diện đường dẫn http/https và tên miền trần", () => {
    expect(classifyQr("HTTP://Example.com/login?a=1")).toEqual({
      kind: "link",
      value: "http://Example.com/login?a=1",
    });
    expect(classifyQr("vietcombank-xacthuc.top/xac-nhan")).toEqual({
      kind: "link",
      value: "https://vietcombank-xacthuc.top/xac-nhan",
    });
    expect(classifyQr("123.456")).toEqual({ kind: "text", value: "123.456" });
    expect(classifyQr("example.a")).toEqual({ kind: "text", value: "example.a" });
  });

  it("xếp các mã không hỗ trợ kèm câu giải thích tiếng Việt (không phân biệt hoa thường)", () => {
    const samples = [
      ["WIFI:T:WPA;S:Home;P:secret;;", /Wi-Fi/],
      ["wifi:s:Cafe;;", /Wi-Fi/],
      ["BEGIN:VCARD\nVERSION:3.0\nFN:An\nEND:VCARD", /danh thiếp/],
      ["BEGIN:VEVENT\nSUMMARY:Hop\nEND:VEVENT", /lịch hẹn/],
      ["SMSTO:0900000001:Hi", /tin nhắn/],
      ["sms:0900000002", /tin nhắn/],
      ["MATMSG:TO:a@example.com;;", /thư điện tử/],
      ["mailto:a@example.com", /thư điện tử/],
      ["TEL:0900000003", /gọi điện/],
      ["GEO:10.77,106.70", /tọa độ/],
    ] as const;
    for (const [payload, pattern] of samples) {
      const r = classifyQr(payload);
      expect(r.kind).toBe("unsupported");
      expect(r.reason).toMatch(pattern);
    }
  });

  it("chuỗi vượt 2.000 ký tự thì xếp chưa hỗ trợ, không sập", () => {
    const exact = "a".repeat(QR_MAX_LENGTH);
    expect(classifyQr(exact).kind).toBe("text");
    const over = "000201" + "1".repeat(QR_MAX_LENGTH);
    const r = classifyQr(over);
    expect(r.kind).toBe("unsupported");
    expect(r.reason).toMatch(/quá dài/i);
  });

  it("nội dung chữ thường và câu có khoảng trắng được xếp là text", () => {
    expect(classifyQr("Chuyển cọc ngay hôm nay để giữ phòng")).toEqual({
      kind: "text",
      value: "Chuyển cọc ngay hôm nay để giữ phòng",
    });
    expect(classifyQr("Mã đơn hàng SG-12345")).toEqual({
      kind: "text",
      value: "Mã đơn hàng SG-12345",
    });
  });

  it("chuỗi rỗng trả về unsupported", () => {
    expect(classifyQr("   ").kind).toBe("unsupported");
  });
});
