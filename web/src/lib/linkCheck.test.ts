import { describe, expect, it } from "vitest";
import type { VerificationResponseData } from "./api";
import { asLink, toLinkVerdict, withLinkVerdict } from "./linkCheck";
import { fromVerification } from "./verifyResult";

const LINK = "https://vietcombank-xacthuc.top";
const url = (over: Record<string, unknown> = {}) => ({
  normalized_url: `${LINK}/`,
  is_malicious: false,
  threat_type: null,
  target_brand: null,
  url_penalty: 0,
  ...over,
});
const post = (over: Partial<VerificationResponseData> = {}) =>
  fromVerification({
    entity_type: "content_text",
    entity_value: "post_analysis",
    credit_score: 100,
    risk_level: "SAFE",
    penalties: { graph_penalty: 0, psychology_penalty: 0, community_penalty: 0, image_penalty: 0 },
    detected_patterns: [],
    what_if_scenarios: [],
    trigger_sos: false,
    graph_depth: 0,
    message: "Thẩm định xong",
    ...over,
  });
const verdictOf = (over: Record<string, unknown> = {}) => toLinkVerdict(LINK, url(over))!;

describe("asLink", () => {
  it.each([
    ["https://vietcombank-xacthuc.top", "https://vietcombank-xacthuc.top"],
    ["HTTPS://Vietcombank-xacthuc.top/A?b=C", "https://Vietcombank-xacthuc.top/A?b=C"],
    ["Http://1.2.3.4/dang-nhap", "http://1.2.3.4/dang-nhap"],
    ["  vietcombank-xacthuc.top\n", "https://vietcombank-xacthuc.top"],
    ["www.shopee.vn/khuyen-mai", "https://www.shopee.vn/khuyen-mai"],
    ["vietcömbank.com", "https://vietcömbank.com"],
    ["xn--vietcmbank-icb.com:8080/x", "https://xn--vietcmbank-icb.com:8080/x"],
    ["vietcombank.com.vn.", "https://vietcombank.com.vn"],
    ["https://vietcombank.com.vn,", "https://vietcombank.com.vn"],
  ])("nhận %s là đường dẫn", (text, expected) => expect(asLink(text)).toBe(expected));

  it.each(["", "   ", "Chào bạn", "xem https://abc.vn nhé", "https://a.vn https://b.vn", "0987654321", "0987.654.321", "1.500.000", "an@gmail.com", "https://", "javascript:alert(1)", "ftp://abc.vn"])(
    "không nhận %j là đường dẫn",
    (text) => expect(asLink(text)).toBeNull(),
  );
});

describe("toLinkVerdict", () => {
  it("link độc hại luôn là Nguy hiểm, kể cả khi máy chủ trừ ít điểm", () => {
    expect(verdictOf({ is_malicious: true, url_penalty: 95 })).toMatchObject({ level: "CRITICAL", score: 5 });
    expect(verdictOf({ is_malicious: true, url_penalty: 30 })).toMatchObject({ level: "CRITICAL", score: 24.9 });
  });

  it("link không độc hại thì xếp mức theo điểm còn lại, điểm trừ ngoài khoảng thì chặn về 0–100", () => {
    expect(verdictOf({ url_penalty: 45 })).toMatchObject({ level: "CAUTION", score: 55 });
    expect(verdictOf({ url_penalty: 140 })).toMatchObject({ level: "CRITICAL", score: 0 });
    expect(verdictOf({ url_penalty: -5 })).toMatchObject({ level: "SAFE", score: 100 });
  });

  it("nói lý do bằng lời thường", () => {
    expect(verdictOf({ is_malicious: true, threat_type: "FAKE_BANK", target_brand: "VIETCOMBANK" }).reason).toBe("Giả mạo trang chính thức của VIETCOMBANK.");
    expect(verdictOf({ is_malicious: true, threat_type: "MALWARE" }).reason).toBe("Phát tán phần mềm độc hại.");
    expect(verdictOf({ threat_type: "SUSPICIOUS_TLD", url_penalty: 45 }).reason).toBe("Đuôi tên miền thường gặp ở trang lừa đảo.");
    expect(verdictOf({ is_malicious: true, threat_type: "toString" }).reason).toBe("Có dấu hiệu lừa đảo.");
    expect(verdictOf().reason).toBeNull();
  });

  it("dữ liệu thiếu hoặc sai kiểu thì coi như chưa kiểm tra được", () => {
    for (const bad of [null, undefined, "x", {}, url({ is_malicious: "true" }), url({ url_penalty: null }), url({ url_penalty: NaN })]) {
      expect(toLinkVerdict(LINK, bad)).toBeNull();
    }
  });
});

describe("link rút gọn", () => {
  const SHORT = "https://bit.ly/abc";
  const short = (over: Record<string, unknown> = {}) =>
    toLinkVerdict(SHORT, url({ normalized_url: SHORT, is_short_link: true, destination_domain: null, destination_url: null, ...over }))!;
  const scam = { destination_domain: "vietcombank-xacthuc.top", destination_url: "https://vietcombank-xacthuc.top/vao", is_malicious: true, url_penalty: 95, target_brand: "VIETCOMBANK" };

  it("dẫn tới trang lừa đảo thì Nguy hiểm và nói rõ tên trang đích", () => {
    const v = withLinkVerdict(SHORT, short(scam), null);
    expect(v.risk.level).toBe("CRITICAL");
    expect(v.linkNote).toBe("Dẫn tới vietcombank-xacthuc.top");
    expect(v.message).toBe("Link rút gọn này dẫn tới vietcombank-xacthuc.top. Giả mạo trang chính thức của VIETCOMBANK.");
    expect(v.entities).toContainEqual({ label: "Trang đích", values: ["https://vietcombank-xacthuc.top/vao"] });
  });

  it("dẫn tới trang chính thức thì An toàn, vẫn cho biết trang đích", () => {
    const v = withLinkVerdict(SHORT, short({ destination_domain: "vietcombank.com.vn", destination_url: "https://vietcombank.com.vn/", is_whitelisted: true }), null);
    expect(v.risk.label).toBe("An toàn");
    expect(v.linkNote).toBe("Dẫn tới vietcombank.com.vn");
  });

  it("chưa xem được trang đích thì Thận trọng, không bao giờ An toàn", () => {
    const v = withLinkVerdict(SHORT, short({ url_penalty: 40 }), post({ is_whitelisted: true }));
    expect(v.risk.level).toBe("CAUTION");
    expect(v.linkNote).toBe("Chưa xem được trang đích");
    expect(v.message).toContain("Chưa xem được trang mà link rút gọn này dẫn tới");
  });

  it("bài đăng nặng hơn thì vẫn giữ trang đích", () => {
    const v = withLinkVerdict(SHORT, short({ destination_domain: "abc.vn" }), post({ credit_score: 15, risk_level: "CRITICAL" }));
    expect(v.risk.level).toBe("CRITICAL");
    expect(v.linkNote).toBe("Dẫn tới abc.vn");
    expect(v.entities).toContainEqual({ label: "Trang đích", values: ["abc.vn"] });
  });

  it("link thường không có dòng trang đích", () => {
    const v = withLinkVerdict(LINK, verdictOf(), null);
    expect(v.linkNote).toBeUndefined();
    expect(v.entities).toHaveLength(1);
  });
});

describe("withLinkVerdict", () => {
  it("link độc hại thắng điểm bài đăng: Nguy hiểm, cần báo gia đình, không kèm bảng trừ điểm của bài đăng", () => {
    const v = withLinkVerdict(LINK, verdictOf({ is_malicious: true, url_penalty: 95, target_brand: "VIETCOMBANK" }), post({ credit_score: 76.2, risk_level: "CAUTION" }));
    expect(v).toMatchObject({ score: 5, sos: true, penalties: null, subject: LINK, message: "Giả mạo trang chính thức của VIETCOMBANK." });
    expect(v.risk.level).toBe("CRITICAL");
    expect(v.entities).toEqual([{ label: "Đường dẫn", values: [`${LINK}/`] }]);
  });

  it("bài đăng nặng hơn thì giữ kết quả bài đăng, chỉ đổi tiêu đề", () => {
    const p = post({ credit_score: 15, risk_level: "CRITICAL", trigger_sos: true });
    expect(withLinkVerdict(LINK, verdictOf(), p)).toEqual({ ...p, subject: LINK });
  });

  it("cùng mức thì lấy điểm thấp hơn", () => {
    const p = post({ credit_score: 52, risk_level: "CAUTION" });
    expect(withLinkVerdict(LINK, verdictOf({ url_penalty: 30 }), p).score).toBe(52);
    expect(withLinkVerdict(LINK, verdictOf({ url_penalty: 45 }), post({ credit_score: 76, risk_level: "CAUTION" })).score).toBe(55);
    expect(withLinkVerdict(LINK, verdictOf({ is_malicious: true, url_penalty: 90 }), post({ credit_score: 3, risk_level: "CRITICAL" })).score).toBe(10);
  });

  it("chỉ ghi An toàn khi máy chủ xác nhận trang chính thức", () => {
    expect(withLinkVerdict(LINK, verdictOf(), post({ is_whitelisted: true })).risk.label).toBe("An toàn");
    expect(withLinkVerdict(LINK, verdictOf(), post()).risk.label).toBe("Chưa có dữ liệu ghi nhận");
    expect(withLinkVerdict(LINK, verdictOf(), null).risk.label).toBe("Chưa có dữ liệu ghi nhận");
    const bad = withLinkVerdict(LINK, verdictOf({ is_malicious: true, url_penalty: 95 }), post({ is_whitelisted: true }));
    expect(bad.isWhitelisted).toBe(false);
    expect(bad.risk.level).toBe("CRITICAL");
  });

  it("không có kết quả bài đăng thì vẫn có lời nhắc và giữ yêu cầu báo gia đình của bài đăng", () => {
    expect(withLinkVerdict(LINK, verdictOf(), null).message).toContain("vẫn cần cảnh giác");
    const p = post({ credit_score: 60, risk_level: "CAUTION", trigger_sos: true });
    expect(withLinkVerdict(LINK, verdictOf({ url_penalty: 60 }), p)).toMatchObject({ score: 40, sos: true });
  });
});
