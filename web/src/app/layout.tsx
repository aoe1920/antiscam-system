import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import WaterFx from "@/components/water/WaterFx";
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
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
            <Link href="/" className="flex items-center gap-2 font-semibold text-slate-900">
              <ShieldCheck className="h-6 w-6 text-red-700" />
              <span>SmartGuard</span>
            </Link>
            <nav className="flex items-center gap-6 text-sm font-medium text-slate-700">
              <Link href="/" className="hover:text-slate-950">
                Kiểm chứng & Đồ thị
              </Link>
              <Link href="/report" className="hover:text-slate-950">
                Tố cáo & Khiếu nại
              </Link>
              <Link href="/admin" className="hover:text-slate-950">
                Quản trị
              </Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
        <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
          SmartGuard — Nhóm 03 (24_31), Khoa Công nghệ Thông tin, Trường ĐH Khoa học Tự nhiên, ĐHQG-HCM
        </footer>
      </body>
    </html>
  );
}
