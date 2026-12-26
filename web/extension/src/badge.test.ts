import { describe, expect, it } from "vitest";
import { badgeLook } from "./badge";

describe("badgeLook", () => {
  it("shouts only for danger and warn", () => {
    expect(badgeLook("danger")).toMatchObject({ text: "!", color: "#d64545" });
    expect(badgeLook("warn")).toMatchObject({ text: "?", color: "#d9921c" });
    expect(badgeLook("safe").text).toBe("");
    expect(badgeLook("unknown").text).toBe("");
    expect(badgeLook(null).text).toBe("");
  });

  it("explains the state in the tooltip", () => {
    expect(badgeLook("danger").title).toBe("SmartGuard: Trang nguy hiểm");
    expect(badgeLook("safe").title).toBe("SmartGuard: Chưa thấy dấu hiệu lừa đảo");
    expect(badgeLook("unknown").title).toBe("SmartGuard: Chưa kiểm tra được");
    expect(badgeLook(null).title).toBe("SmartGuard");
  });
});
