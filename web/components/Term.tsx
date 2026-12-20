"use client";
/** A word with a plain-language definition: tap or focus-and-Enter to open, Esc or tap elsewhere to close. */
import { useEffect, useId, useRef, useState } from "react";
import { GLOSSARY } from "@/lib/glossary";
import { useLang } from "@/lib/i18n";

export default function Term({ k, children }: { k: keyof typeof GLOSSARY; children?: React.ReactNode }) {
  const e = GLOSSARY[k];
  const lang = useLang();
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!pos) return;
    const close = (ev: Event) => {
      if (ev instanceof KeyboardEvent && ev.key !== "Escape") return;
      if (ev.type === "mousedown" && btn.current?.parentElement?.contains(ev.target as Node)) return;
      setPos(null);
      if (ev instanceof KeyboardEvent) btn.current?.focus();
    };
    document.addEventListener("keydown", close);
    document.addEventListener("mousedown", close);
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", close);
      window.removeEventListener("resize", close);
    };
  }, [pos]);

  const toggle = () => {
    if (pos) { setPos(null); return; }
    const r = btn.current!.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const width = Math.min(300, vw - 24);
    setPos({ left: Math.max(12, Math.min(r.left, vw - width - 12)), top: r.bottom + 6, width });
  };

  return (
    <span className="relative">
      <button
        ref={btn}
        type="button"
        onClick={toggle}
        aria-expanded={!!pos}
        aria-controls={id}
        className="term"
      >
        {children ?? e.term}
      </button>
      {pos && (
        <span
          id={id}
          role="note"
          className="fixed z-40 card shadow-lg p-3 text-[13px] leading-relaxed text-ink-2 font-normal text-left normal-case tracking-normal"
          style={{ left: pos.left, top: pos.top, width: pos.width }}
        >
          <span className="block font-semibold text-ink mb-1">{e.term}</span>
          {lang === "hi" ? e.hi : e.en}
        </span>
      )}
    </span>
  );
}
