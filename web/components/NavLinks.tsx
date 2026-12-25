"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { T } from "@/lib/i18n";

/** Main navigation: the three public tasks first, then the reference sections. */
const NAV: [string, string, string][] = [
  ["/find/", "Find advocates", "वकील खोजें"],
  ["/track/", "Track a case", "केस ट्रैक करें"],
  ["/case-time/", "Case times", "केस का समय"],
  ["/standings/", "Standings", "वकीलों की स्थिति"],
  ["/cause-lists/", "Cause lists", "वाद सूचियाँ"],
  ["/compare/", "Compare", "तुलना"],
  ["/high-courts/", "High Courts", "हाई कोर्ट"],
  ["/judgments/", "Judgments", "फ़ैसले"],
  ["/help/", "Help", "सहायता"],
];

export default function NavLinks({ className }: { className: string }) {
  const path = usePathname();
  return (
    <>
      {NAV.map(([h, en, hi]) => {
        const on = path === h || path === h.slice(0, -1) || (h !== "/" && path.startsWith(h));
        return (
          <Link key={h} href={h} className={`${className} ${on ? "text-accent font-medium" : ""}`} aria-current={on ? "page" : undefined}>
            <T en={en} hi={hi} />
          </Link>
        );
      })}
    </>
  );
}
