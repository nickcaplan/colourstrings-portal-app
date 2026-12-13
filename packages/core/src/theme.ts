import { tourReadOnly } from "./tourState";
// Follows the device setting. With no device preference it is light.
// The header toggle overrides the device and the browser remembers the choice.
const KEY = "cms-theme";
export type Theme = "dark" | "light";
const saved = (): Theme | null => {
  try { const v = localStorage.getItem(KEY); return v === "dark" || v === "light" ? v : null; } catch { return null; }
};
const device = (): Theme => (typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
export const currentTheme = (): Theme => saved() ?? device();
function paint(): void {
  const t = currentTheme();
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "dark" ? "#0F1419" : "#F7F6F3");
}
export function applyTheme(): void {
  paint();
  if (typeof matchMedia === "function") matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (!saved()) paint(); });
}
export function toggleTheme(): Theme {
  if (tourReadOnly()) return currentTheme();
  const next: Theme = currentTheme() === "dark" ? "light" : "dark";
  try { localStorage.setItem(KEY, next); } catch { /* private mode: lasts for this page only */ }
  document.documentElement.dataset.theme = next;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next === "dark" ? "#0F1419" : "#F7F6F3");
  return next;
}
export const themeLabel = (): string => (currentTheme() === "dark" ? "light mode" : "dark mode");
