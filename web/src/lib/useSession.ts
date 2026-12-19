"use client";

import { useSyncExternalStore } from "react";
import { sessionSnapshot, subscribeSession, type Session } from "./auth";

const serverSnapshot = () => null;

export function useSession(): Session | null {
  return useSyncExternalStore(subscribeSession, () => sessionSnapshot(), serverSnapshot);
}
