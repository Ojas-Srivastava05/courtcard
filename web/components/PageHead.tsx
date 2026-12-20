"use client";
import { T } from "@/lib/i18n";

/** Title band for the public pages, in English or Hindi. */
export function PageHead({ en, hi, subEn, subHi, children }: { en: string; hi: string; subEn?: React.ReactNode; subHi?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="bg-panel border-b rule">
      <div className="max-w-5xl mx-auto px-4 sm:px-5 py-8 sm:py-10">
        <h1 className="serif text-[1.75rem] sm:text-4xl font-semibold leading-tight"><T en={en} hi={hi} /></h1>
        {subEn && <p className="text-ink-2 mt-3 max-w-[66ch] leading-relaxed"><T en={subEn} hi={subHi ?? subEn} /></p>}
        {children}
      </div>
    </section>
  );
}
