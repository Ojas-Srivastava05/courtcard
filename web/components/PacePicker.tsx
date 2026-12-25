"use client";
/** Court and kind-of-case selectors kept in the address (?court=bombay&p=property), shared by /standings/ and /case-time/. */
import { useRouter, useSearchParams } from "next/navigation";
import { KIND_LABEL, type PaceIndex } from "@/lib/pace";
import { courtShort } from "@/lib/fmt";
import { T, useT } from "@/lib/i18n";

export function usePick() {
  const sp = useSearchParams();
  const router = useRouter();
  const set = (path: string, next: Record<string, string>) => {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(next)) if (v) q.set(k, v); else q.delete(k);
    router.replace(`${path}?${q.toString()}`, { scroll: false });
  };
  const p = sp.get("p") ?? "";
  return { court: sp.get("court") ?? "", kind: Object.hasOwn(KIND_LABEL, p) ? p : "all", set };
}

export default function PacePicker({ ix, path, has }: { ix: PaceIndex; path: string; has: (c: PaceIndex["courts"][number], kind: string) => boolean }) {
  const { court, kind, set } = usePick();
  const t = useT();
  const cur = ix.courts.find((c) => c.slug === court);
  const courts = [...ix.courts].filter((c) => has(c, "all")).sort((a, b) => courtShort(a.name).localeCompare(courtShort(b.name)));
  const missing = ix.courts.filter((c) => !Object.keys(c.time).length).map((c) => courtShort(c.name)).join(", ");
  const sel = "mt-1.5 h-11 px-3 w-full text-[15px]";
  return (
    <div className="grid sm:grid-cols-2 gap-4">
      <label className="text-sm font-medium"><T en="High Court" hi="हाई कोर्ट" />
        <select className={sel} value={cur ? court : ""} onChange={(e) => set(path, { court: e.target.value })}>
          <option value="">{t("Choose a court", "अदालत चुनें")}</option>
          {courts.map((c) => <option key={c.slug} value={c.slug}>{courtShort(c.name)}</option>)}
        </select>
      </label>
      <label className="text-sm font-medium"><T en="Kind of case" hi="केस का प्रकार" />
        <select className={sel} value={kind} onChange={(e) => set(path, { p: e.target.value === "all" ? "" : e.target.value })}>
          {Object.entries(KIND_LABEL).map(([k, [en, hi]]) => <option key={k} value={k} disabled={!!cur && !has(cur, k)}>{t(en, hi)}</option>)}
        </select>
      </label>
      {missing && <p className="text-[13px] text-muted sm:col-span-2"><T en={`Not available: ${missing}. The open data does not record how its cases ended.`} hi={`उपलब्ध नहीं: ${missing}। खुले डेटा में यह दर्ज नहीं कि वहाँ केस कैसे ख़त्म हुए।`} /></p>}
    </div>
  );
}
