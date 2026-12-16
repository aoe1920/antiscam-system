import type { Metadata } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import WaterFx from "@/components/water/WaterFx";
import WaterShimmer from "@/components/water/WaterShimmer";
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
  title: { default: "Tổng quan · SmartGuard", template: "%s · SmartGuard" },
  description: "Hệ thống kiểm chứng đa phương thức bằng đồ thị liên kết thực thể Neo4j",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${display.variable} ${sans.variable}`}>
      <body className="min-h-screen flex flex-col">
        <div className="sea" aria-hidden="true" />
        <WaterShimmer />
        <WaterFx />
        <div className="w-full px-4 pt-5 sm:px-6 lg:px-8">
          <TopBar />
        </div>
        <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-5 sm:px-6">
          <main id="main" tabIndex={-1} className="flex-1 py-6 focus:outline-none">
            {children}
          </main>
          <footer className="py-4 text-center">
            <p className="site-foot">SmartGuard · Nhóm 03 (24_31) · Khoa CNTT, ĐH Khoa học Tự nhiên, ĐHQG-HCM</p>
          </footer>
        </div>
      </body>
    </html>
  );
}
