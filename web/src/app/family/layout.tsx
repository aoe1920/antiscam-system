import type { Metadata } from "next";

export const metadata: Metadata = { title: "Gia đình" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
