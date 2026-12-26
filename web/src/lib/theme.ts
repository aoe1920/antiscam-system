export type Theme = "light" | "dark";

export const THEME_KEY = "smartguard.theme";

export const THEME_SCRIPT = `try {
  if (localStorage.getItem(${JSON.stringify(THEME_KEY)}) === "dark") {
    document.documentElement.dataset.theme = "dark";
  }
} catch (e) {}`;

export function currentTheme(root: HTMLElement = document.documentElement): Theme {
  return root.dataset.theme === "dark" ? "dark" : "light";
}

export function toggleTheme(root: HTMLElement = document.documentElement): Theme {
  const next: Theme = currentTheme(root) === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    return next;
  }
  return next;
}
