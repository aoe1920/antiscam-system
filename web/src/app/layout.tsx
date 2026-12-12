import type { Metadata } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import WaterFx from "@/components/water/WaterFx";
import TopBar from "@/components/shell/TopBar";
import "./globals.css";

const display = Fraunces({
  subsets: ["latin", "vietnamese"],
  axes: ["SOFT", "opsz"],
  variable: "--font-disp",
  display: "swap",
});

const sans = Plus_Jakarta_Sans({
  subsets: ["latin", "vietnamese"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SmartGuard — Kiểm chứng & Cảnh báo Lừa đảo Trực tuyến",
  description: "Hệ thống kiểm chứng đa phương thức bằng đồ thị liên kết thực thể Neo4j",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${display.variable} ${sans.variable}`}>
      <body className="min-h-screen flex flex-col">
        <div className="sea" aria-hidden="true" />
        <WaterFx />
        <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-5 sm:px-6">
          <TopBar />
          <main id="main" className="flex-1 py-6">
            {children}
          </main>
          <footer className="py-4 text-center text-xs text-[var(--ink3)]">
            SmartGuard · Nhóm 03 (24_31) · Khoa CNTT, ĐH Khoa học Tự nhiên, ĐHQG-HCM
          </footer>
        </div>
      </body>
    </html>
  );
}
