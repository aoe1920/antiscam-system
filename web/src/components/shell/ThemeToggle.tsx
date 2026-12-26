"use client";

import { MoonStar, Sun } from "lucide-react";
import { toggleTheme } from "@/lib/theme";

export default function ThemeToggle() {
  return (
    <button type="button" className="btn btn-icon glass tbar-btn theme-toggle" data-trail onClick={() => toggleTheme()}>
      <span className="theme-night" title="Chuyển sang chế độ tối">
        <MoonStar size={20} strokeWidth={1.7} aria-hidden="true" />
        <span className="sr-only">Chuyển sang chế độ tối</span>
      </span>
      <span className="theme-day" title="Chuyển sang chế độ sáng">
        <Sun size={21} strokeWidth={1.7} aria-hidden="true" />
        <span className="sr-only">Chuyển sang chế độ sáng</span>
      </span>
    </button>
  );
}
