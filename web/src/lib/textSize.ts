export type TextSize = "normal" | "large";

export const TEXT_SIZE_KEY = "sg_large_text";

export const TEXT_SIZE_SCRIPT = `try {
  if (localStorage.getItem(${JSON.stringify(TEXT_SIZE_KEY)}) === "large") {
    document.documentElement.dataset.textSize = "large";
  }
} catch (e) {}`;

export function currentTextSize(root: HTMLElement = document.documentElement): TextSize {
  return root.dataset.textSize === "large" ? "large" : "normal";
}

export function setTextSize(size: TextSize, root: HTMLElement = document.documentElement): TextSize {
  if (size === "large") {
    root.dataset.textSize = "large";
  } else {
    delete root.dataset.textSize;
  }
  try {
    localStorage.setItem(TEXT_SIZE_KEY, size);
  } catch {
    return size;
  }
  return size;
}

export function toggleTextSize(root: HTMLElement = document.documentElement): TextSize {
  return setTextSize(currentTextSize(root) === "large" ? "normal" : "large", root);
}
