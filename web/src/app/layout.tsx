import type { Metadata } from "next";
import Link from "next/link";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import WaterFx from "@/components/water/WaterFx";
import WaterShimmer from "@/components/water/WaterShimmer";
import Intro from "./Intro";
import TopBar from "@/components/shell/TopBar";
import "./globals.css";
import "./amber.css";
import { TEXT_SIZE_SCRIPT } from "@/lib/textSize";
import { THEME_SCRIPT } from "@/lib/theme";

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
    <html lang="vi" suppressHydrationWarning className={`${display.variable} ${sans.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: TEXT_SIZE_SCRIPT }} />
      </head>
      <body className="min-h-screen flex flex-col">
        <div className="sea" aria-hidden="true" />
        <WaterShimmer />
        <WaterFx />
        <Intro />
        <div className="w-full px-4 pt-5 sm:px-6 lg:px-8">
          <TopBar />
        </div>
        <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-5 sm:px-6">
          <main id="main" tabIndex={-1} className="flex-1 py-6 focus:outline-none">
            {children}
          </main>
          <footer className="py-4 text-center">
            <p className="site-foot">
              <span>&copy; 2026 SmartGuard. All rights reserved.</span>
              <span aria-hidden="true">&middot;</span>
              <Link href="/privacy" className="site-foot-link">
                Chính sách bảo mật
              </Link>
              <span aria-hidden="true">&middot;</span>
              <Link href="/extension" className="site-foot-link">
                Tiện ích trình duyệt
              </Link>
              <span aria-hidden="true">&middot;</span>
              <a
                href="https://github.com/aoe1920/antiscam-system"
                target="_blank"
                rel="noopener noreferrer"
                className="site-foot-link"
              >
                <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.5 7.5 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
                </svg>
                <span>GitHub</span>
              </a>
            </p>
          </footer>
        </div>
      </body>
    </html>
  );
}
