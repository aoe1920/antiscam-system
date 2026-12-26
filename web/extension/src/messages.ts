export type Message = { type: "inspect"; url: string } | { type: "allow"; host: string };

export function isMessage(m: unknown): m is Message {
  if (!m || typeof m !== "object") return false;
  const o = m as Record<string, unknown>;
  if (o.type === "inspect") return typeof o.url === "string";
  if (o.type === "allow") return typeof o.host === "string" && o.host.length > 0;
  return false;
}
