"use client";

import { usePathname, useRouter } from "next/navigation";
import { INTRO_EVENT } from "@/lib/intro";

export default function IntroReplay() {
  const pathname = usePathname();
  const router = useRouter();

  const replay = () => {
    if (pathname !== "/") router.push("/");
    window.scrollTo(0, 0);
    window.dispatchEvent(new Event(INTRO_EVENT));
  };

  return (
    <button type="button" className="site-foot-link" onClick={replay}>
      Xem lại giới thiệu
    </button>
  );
}
