"use client";

import { useSyncExternalStore } from "react";
import { sessionSnapshot, subscribeSession, type Session } from "./auth";

const serverSnapshot = () => null;

/** Phiên đăng nhập hiện tại, tự cập nhật khi đăng nhập, đăng xuất hoặc đổi ở tab khác. */
export function useSession(): Session | null {
  return useSyncExternalStore(subscribeSession, () => sessionSnapshot(), serverSnapshot);
}
