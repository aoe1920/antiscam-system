import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TEXT_SIZE_KEY, TEXT_SIZE_SCRIPT, currentTextSize, setTextSize, toggleTextSize } from "./textSize";

const root = document.documentElement;
const runScript = () => new Function(TEXT_SIZE_SCRIPT)();

beforeEach(() => {
  delete root.dataset.textSize;
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  delete root.dataset.textSize;
});

describe("TEXT_SIZE_SCRIPT", () => {
  it("bật chữ lớn trước khi vẽ khi đã lưu sg_large_text = large", () => {
    localStorage.setItem(TEXT_SIZE_KEY, "large");
    runScript();
    expect(root.dataset.textSize).toBe("large");
  });

  it("giữ cỡ thường khi chưa lưu hoặc giá trị khác large", () => {
    runScript();
    expect(root.dataset.textSize).toBeUndefined();
    localStorage.setItem(TEXT_SIZE_KEY, "normal");
    runScript();
    expect(root.dataset.textSize).toBeUndefined();
    localStorage.setItem(TEXT_SIZE_KEY, "LARGE");
    runScript();
    expect(root.dataset.textSize).toBeUndefined();
  });

  it("không làm sập trang khi trình duyệt chặn localStorage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    expect(runScript).not.toThrow();
    expect(root.dataset.textSize).toBeUndefined();
  });
});

describe("toggleTextSize & setTextSize", () => {
  it("bật tắt qua lại và lưu đúng khóa sg_large_text", () => {
    expect(TEXT_SIZE_KEY).toBe("sg_large_text");
    expect(currentTextSize()).toBe("normal");
    expect(toggleTextSize()).toBe("large");
    expect(root.dataset.textSize).toBe("large");
    expect(localStorage.getItem(TEXT_SIZE_KEY)).toBe("large");

    expect(toggleTextSize()).toBe("normal");
    expect(root.dataset.textSize).toBeUndefined();
    expect(localStorage.getItem(TEXT_SIZE_KEY)).toBe("normal");
  });

  it("script đọc lại đúng trạng thái chữ lớn sau khi tải lại", () => {
    setTextSize("large");
    delete root.dataset.textSize;
    runScript();
    expect(root.dataset.textSize).toBe("large");
  });

  it("vẫn đổi ở phiên hiện tại khi không ghi được localStorage", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(toggleTextSize()).toBe("large");
    expect(root.dataset.textSize).toBe("large");
  });
});
