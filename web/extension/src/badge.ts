import { LEVEL_TEXT, type Level } from "./verdict.js";

export type BadgeLook = { text: string; color: string; title: string };

export function badgeLook(level: Level | null): BadgeLook {
  if (level === "danger") return { text: "!", color: "#d64545", title: "SmartGuard: " + LEVEL_TEXT.danger };
  if (level === "warn") return { text: "?", color: "#d9921c", title: "SmartGuard: " + LEVEL_TEXT.warn };
  if (level === "safe") return { text: "", color: "#2f9a6f", title: "SmartGuard: " + LEVEL_TEXT.safe };
  if (level === "unknown") return { text: "", color: "#6b7a90", title: "SmartGuard: " + LEVEL_TEXT.unknown };
  return { text: "", color: "#6b7a90", title: "SmartGuard" };
}
