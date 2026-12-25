import { Moon, Sun } from "lucide-react";
export function ThemeToggle({ label = "Перемкнути тему" }: { label?: string }) {
  return (
    <button
      aria-label={label}
      className="ml-auto size-11 shrink-0 text-accent"
      onClick={() => {
        const root = document.documentElement;
        const theme = root.dataset.theme === "light" ? "dark" : "light";
        root.dataset.theme = theme;
        localStorage.setItem("wild-deck-theme", theme);
      }}
    >
      <Sun size={18} className="[[data-theme=light]_&]:hidden" />
      <Moon size={18} className="hidden [[data-theme=light]_&]:block" />
    </button>
  );
}
