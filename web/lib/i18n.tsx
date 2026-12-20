"use client";
/** English / Hindi for the public pages (home, find, track, compare, help).
 *  Static strings only: names, case titles and court data stay as printed.
 *  The page is built in English; the choice is kept in this browser and applied after load. */
import { useEffect, useSyncExternalStore } from "react";

export type Lang = "en" | "hi";
const KEY = "cc-lang";
const EVT = "cc-lang";

function read(): Lang {
  try { return localStorage.getItem(KEY) === "hi" ? "hi" : "en"; } catch { return "en"; }
}
function subscribe(cb: () => void) {
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener(EVT, cb); window.removeEventListener("storage", cb); };
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, read, () => "en");
}

export function setLang(l: Lang) {
  try { localStorage.setItem(KEY, l); } catch { /* private mode: applies to this page only */ }
  document.documentElement.lang = l === "hi" ? "hi" : "en";
  window.dispatchEvent(new Event(EVT));
}

/** Inline text in both languages: <T en="Track a case" hi="केस ट्रैक करें" /> */
export function T({ en, hi }: { en: React.ReactNode; hi: React.ReactNode }) {
  return <>{useLang() === "hi" ? hi : en}</>;
}

/** Pick a string (for placeholders, aria-labels, titles). */
export function useT() {
  const l = useLang();
  return (en: string, hi: string) => (l === "hi" ? hi : en);
}

export function LangToggle() {
  const l = useLang();
  useEffect(() => { document.documentElement.lang = l; }, [l]);
  return (
    <button
      type="button"
      onClick={() => setLang(l === "hi" ? "en" : "hi")}
      className="shrink-0 text-[13px] px-2 h-8 rounded-[3px] border rule text-ink-2 hover:border-[var(--ink-2)]"
      aria-label={l === "hi" ? "Switch to English" : "हिन्दी में देखें (Switch to Hindi)"}
      lang={l === "hi" ? "en" : "hi"}
    >
      {l === "hi" ? "English" : "हिन्दी"}
    </button>
  );
}
