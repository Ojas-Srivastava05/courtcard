"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import GuideChat from "@/components/GuideChat";

/** Opens the guide in a panel (full screen on phones). Closed by default.
 *  Inline (default): a card with a button, for the home page's slot. floating: a corner button for any page. */
export default function GuideLauncher({ floating = false }: { floating?: boolean }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", esc);
    // Stop the page behind from scrolling while the full-screen panel is open on a phone.
    const prev = document.body.style.overflow;
    if (window.matchMedia("(max-width: 639px)").matches) document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", esc); document.body.style.overflow = prev; };
  }, [open]);

  return (
    <>
      {floating ? (!open && (
        <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog"
          className="fixed z-40 bottom-4 right-4 sm:bottom-6 sm:right-6 btn btn-primary shadow-lg !rounded-full !px-4 !py-2.5">
          <span aria-hidden>⚖</span> Need a lawyer? Ask the guide
        </button>
      )) : (
        <div className="card px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="text-sm text-ink-2 flex-1">
            <span className="font-medium text-ink">Not sure which court or what to do next?</span> Describe your problem in English or Hindi.
            The guide suggests the usual court, the general next step, and advocates with recorded cases there.
          </div>
          <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className="btn btn-primary shrink-0">Ask the guide</button>
        </div>
      )}
      {open && (
        <div role="dialog" aria-modal="false" aria-label="Courtcard guide"
          className="fixed z-50 inset-0 sm:inset-auto sm:bottom-6 sm:right-6 sm:w-[25rem] sm:h-[min(40rem,calc(100vh-3rem))] bg-panel sm:border rule sm:rounded-[3px] sm:shadow-2xl flex flex-col">
          <div className="flex items-center gap-2 px-4 h-12 border-b rule shrink-0">
            <span className="serif font-semibold text-ink">Courtcard guide</span>
            <span className="text-[11px] text-muted border rule rounded-[2px] px-1">beta</span>
            <Link href="/guide/" className="ml-auto text-[12px] text-muted hover:text-ink" onClick={() => setOpen(false)}>Full page</Link>
            <button type="button" onClick={() => setOpen(false)} className="ml-2 w-8 h-8 grid place-items-center text-xl text-muted hover:text-ink" aria-label="Close guide">×</button>
          </div>
          <div className="flex-1 min-h-0"><GuideChat compact /></div>
        </div>
      )}
    </>
  );
}
