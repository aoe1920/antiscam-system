import { describe, expect, it } from "vitest";
import { hideNumbers } from "./privateText";

describe("hideNumbers", () => {
  it.each([
    ["Gọi 0900.000.614 hoặc +84 900 000 615", "Gọi ***614 hoặc ***615"],
    ["STK 9704 0000 0615 VCB", "STK ***615 VCB"],
    ["Cọc 3.000.000đ trước 31.12.2026", "Cọc 3.000.000đ trước 31.12.2026"],
    ["Phòng 12, giá 500.000", "Phòng 12, giá 500.000"],
  ])("%s", (text, expected) => expect(hideNumbers(text)).toBe(expected));
});
