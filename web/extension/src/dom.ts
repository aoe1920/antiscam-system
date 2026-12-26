type Attrs = Record<string, string>;

export function el(tag: string, attrs: Attrs = {}, kids: (Node | string | null)[] = []): HTMLElement {
  const n = document.createElement(tag);
  Object.keys(attrs).forEach((k) => n.setAttribute(k, attrs[k]));
  kids.forEach((k) => {
    if (k !== null) n.append(k);
  });
  return n;
}
