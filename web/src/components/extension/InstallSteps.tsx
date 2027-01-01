"use client";

import { useEffect, useState } from "react";
import Segmented from "@/components/ui/Segmented";

type Browser = "chrome" | "edge";

const NAMES: { id: Browser; label: string }[] = [
  { id: "chrome", label: "Chrome" },
  { id: "edge", label: "Edge" },
];

const WORDS: Record<Browser, { address: string; developer: string; where: string; load: string }> = {
  chrome: {
    address: "chrome://extensions",
    developer: "Chế độ dành cho nhà phát triển",
    where: "ở góc trên bên phải",
    load: "Tải tiện ích đã giải nén",
  },
  edge: {
    address: "edge://extensions",
    developer: "Chế độ nhà phát triển",
    where: "ở cột bên trái",
    load: "Tải phần mở rộng đã giải nén",
  },
};

export default function InstallSteps() {
  const [browser, setBrowser] = useState<Browser>("chrome");
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const words = WORDS[browser];

  useEffect(() => {
    if (/ Edg\//.test(navigator.userAgent)) setBrowser("edge");
  }, []);

  const choose = (next: Browser) => {
    setBrowser(next);
    setCopied(null);
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(words.address);
      setCopied("yes");
    } catch {
      setCopied("no");
    }
  };

  return (
    <div className="ext-guide">
      <Segmented options={NAMES} value={browser} onChange={choose} label="Trình duyệt bạn đang dùng" />
      <ol className="ext-steps">
        <li>
          Bấm nút <b>Tải tiện ích</b> ở trên. Tệp <b>smartguard-extension.zip</b> được lưu trong thư mục Tải xuống (Downloads).
        </li>
        <li>
          Mở thư mục đó, bấm chuột phải vào tệp rồi chọn <b>Giải nén tất cả</b> (Extract All). Bạn có thêm một thư mục cùng tên. Hãy giữ thư mục này, xóa đi thì tiện ích ngừng chạy.
        </li>
        <li>
          Mở một thẻ mới, chép địa chỉ <b className="ext-code">{words.address}</b> vào ô địa chỉ rồi nhấn Enter.{" "}
          <button type="button" className="vf-link" onClick={copy}>
            Chép địa chỉ này
          </button>
          <span role="status" className="ext-copied">
            {copied === "yes" && " Đã chép."}
            {copied === "no" && " Chưa chép được, bạn gõ tay giúp nhé."}
          </span>
        </li>
        <li>
          Bật nút <b>{words.developer}</b> {words.where}.
        </li>
        <li>
          Bấm <b>{words.load}</b>, rồi chọn thư mục vừa giải nén ở bước 2.
        </li>
        <li>
          Thấy <b>SmartGuard</b> trong danh sách là xong. Bấm hình mảnh ghép cạnh ô địa chỉ và ghim SmartGuard để dễ nhìn thấy.
        </li>
      </ol>
    </div>
  );
}
