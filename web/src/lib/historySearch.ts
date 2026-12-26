export function foldVi(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

export function matchesQuery(fields: readonly string[], query: string): boolean {
  const words = foldVi(query).trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const hay = foldVi(fields.join(" "));
  const digits = fields.join(" ").replace(/\D/g, "");
  const qDigits = query.replace(/[\s.\-]/g, "");
  if (/^\d{3,}$/.test(qDigits) && digits.includes(qDigits)) return true;
  return words.every((w) => hay.includes(w));
}
