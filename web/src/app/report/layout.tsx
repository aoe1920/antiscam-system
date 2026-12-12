import type { Metadata } from "next";

export const metadata: Metadata = { title: "Tố cáo" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
