"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "@/components/icons";

const STORAGE_KEY = "sb-theme";
const THEME_EVENT = "sb-theme-change";

type Theme = "light" | "dark";

function getCurrentTheme(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

type TransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => { finished: Promise<void> };
};

function commitTheme(theme: Theme) {
  const root = document.documentElement;

  root.dataset.theme = theme;
  root.style.colorScheme = theme;

  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage can be unavailable in private browsing modes.
  }

  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    meta.setAttribute("content", theme === "light" ? "#f2ead8" : "#0a1420");
  });

  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: theme }));
}

function applyTheme(theme: Theme) {
  const transitionDocument = document as TransitionDocument;
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  if (!transitionDocument.startViewTransition || reduceMotion) {
    commitTheme(theme);
    return;
  }

  try {
    transitionDocument.startViewTransition(() => commitTheme(theme));
  } catch {
    commitTheme(theme);
  }
}

export function ThemeToggle({
  variant = "icon",
}: {
  variant?: "icon" | "wide";
}) {
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    setTheme(getCurrentTheme());

    const sync = () => setTheme(getCurrentTheme());

    window.addEventListener(THEME_EVENT, sync);
    window.addEventListener("storage", sync);

    return () => {
      window.removeEventListener(THEME_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const nextTheme = theme === "dark" ? "light" : "dark";
  const label =
    nextTheme === "light"
      ? "Включить светлую тему"
      : "Включить тёмную тему";

  return (
    <button
      type="button"
      className={`theme-toggle theme-toggle--${variant}`}
      onClick={() => applyTheme(nextTheme)}
      aria-label={label}
      title={label}
    >
      <span className="theme-toggle__icon theme-toggle__icon--sun" aria-hidden="true">
        <Sun size={17} />
      </span>
      <span className="theme-toggle__icon theme-toggle__icon--moon" aria-hidden="true">
        <Moon size={17} />
      </span>
      {variant === "wide" ? (
        <>
          <span className="theme-toggle__label theme-toggle__label--to-light">
            Светлая тема
          </span>
          <span className="theme-toggle__label theme-toggle__label--to-dark">
            Тёмная тема
          </span>
        </>
      ) : null}
    </button>
  );
}
