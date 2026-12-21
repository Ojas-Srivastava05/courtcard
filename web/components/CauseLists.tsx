"use client";
/** Daily cause lists fetched from High Courts that publish them openly. Data: /data/causelists/. */
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { T, useT } from "@/lib/i18n";
import { asset } from "@/lib/links";
import { fmtDate } from "@/lib/fmt";

type DateInfo = { date: string; items: number; benches: number; fetched: string };
type CourtInfo = { id: string; name: string; hc_code: string; source: string; note: string; dates: DateInfo[] };
type Index = { v: number; generated: string; courts: CourtInfo[] };
type Adv = [string] | [string, string];
type Item = { b: number; n: string; c: string; s?: string; x?: string[]; p?: string; pa?: Adv[]; ra?: Adv[]; cnr?: string };
type Bench = { court: string; judges: string[] };
type ListFile = { court: string; name: string; date: string; fetched: string; source: string; benches: Bench[]; items: Item[] };

function benchLabel(b: Bench, i: number) {
  const judges = b.judges.map((j) => j.replace(/^THE HONOURABLE\s+/i, "").replace(/^HON'?BLE\s+/i, "")).filter(Boolean);
  return judges.length ? `${b.court} · ${judges.join(" · ")}` : `${b.court} (${i + 1})`;
}

function AdvList({ rows }: { rows?: Adv[] }) {
  if (!rows?.length) return <span className="text-muted">—</span>;
  return (
    <ul className="space-y-0.5">
      {rows.map((a, i) => (
        <li key={i}>
          {a[1] ? <Link href={`/advocate/?id=${a[1]}`} className="link">{a[0]}</Link> : a[0]}
        </li>
      ))}
    </ul>
  );
}

export default function CauseLists() {
  const t = useT();
  const q = useSearchParams();
  const [index, setIndex] = useState<Index | null>(null);
  const [err, setErr] = useState("");
  const [court, setCourt] = useState(q.get("court") || "");
  const [day, setDay] = useState(q.get("date") || "");
  const [list, setList] = useState<ListFile | null>(null);
  const [find, setFind] = useState("");
  const [bench, setBench] = useState("0");

  useEffect(() => {
    fetch(asset("/data/causelists/index.json"))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Index) => {
        setIndex(d);
        const first = d.courts.find((c) => c.dates.length) || d.courts[0];
        setCourt((c) => c || first?.id || "");
      })
      .catch(() => setErr("The cause lists could not be loaded. / वाद सूचियाँ लोड नहीं हो सकीं।"));
  }, []);

  const current = index?.courts.find((c) => c.id === court);
  useEffect(() => {
    if (!current) return;
    const dates = current.dates.map((d) => d.date);
    const next = dates.includes(day) ? day : dates[dates.length - 1] || "";
    if (next !== day) setDay(next);
  }, [current, day]);

  useEffect(() => {
    if (!court || !day) { setList(null); return; }
    let live = true;
    setList(null);
    fetch(asset(`/data/causelists/${court}/${day}.json`))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: ListFile) => { if (live) setList(d); })
      .catch(() => { if (live) { setList(null); setErr("That day's list could not be loaded. / उस दिन की सूची लोड नहीं हो सकी।"); } });
    return () => { live = false; };
  }, [court, day]);

  const needle = find.trim().toLowerCase();
  useEffect(() => { setBench("0"); }, [court, day]);
  const items = useMemo(() => {
    if (!list) return [];
    const pool = needle || bench === "all" ? list.items : list.items.filter((it) => String(it.b) === bench);
    if (!needle) return pool;
    return pool.filter((it) => {
      const blob = [it.c, it.p, it.s, ...(it.x || []), ...(it.pa || []).map((a) => a[0]), ...(it.ra || []).map((a) => a[0])].join(" ").toLowerCase();
      return blob.includes(needle);
    });
  }, [list, needle, bench]);

  const groups = useMemo(() => {
    const map = new Map<number, Item[]>();
    for (const it of items) {
      const arr = map.get(it.b) || [];
      arr.push(it);
      map.set(it.b, arr);
    }
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [items]);

  if (err && !index) return <p className="text-neg">{err}</p>;
  if (!index) return <p className="text-muted"><T en="Loading cause lists…" hi="वाद सूचियाँ लोड हो रही हैं…" /></p>;

  const any = index.courts.some((c) => c.dates.length);
  return (
    <div className="grid gap-6">
      <p className="text-sm text-ink-2 max-w-[68ch] leading-relaxed">
        <T en="Only courts that publish the daily list openly are included. A name is linked to a Courtcard profile only when it matches exactly one advocate of that High Court. This is a copy of the published list, not a court record you should rely on in place of the original."
           hi="केवल वे अदालतें शामिल हैं जो दैनिक सूची खुले में प्रकाशित करती हैं। कोई नाम Courtcard प्रोफ़ाइल से तभी जुड़ता है जब वह उस हाई कोर्ट के ठीक एक वकील से मेल खाए। यह प्रकाशित सूची की प्रति है, मूल सूची की जगह भरोसा करने वाला अदालती रिकॉर्ड नहीं।" />
      </p>

      {!any ? (
        <p className="card p-5 text-ink-2"><T en="No cause list is on hand yet. The nightly update fetches today's and tomorrow's lists from the covered courts." hi="अभी कोई वाद सूची उपलब्ध नहीं है। रात का अपडेट कवर की गई अदालतों से आज और कल की सूचियाँ लाता है।" /></p>
      ) : (
        <>
          <form className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3" onSubmit={(e) => e.preventDefault()}>
            <label className="text-sm">
              <span className="block font-medium mb-1"><T en="Court" hi="अदालत" /></span>
              <select value={court} onChange={(e) => { setCourt(e.target.value); setDay(""); setFind(""); }} className="h-10 px-3 w-full">
                {index.courts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="text-sm">
              <span className="block font-medium mb-1"><T en="Date" hi="तारीख़" /></span>
              <select value={day} onChange={(e) => setDay(e.target.value)} className="h-10 px-3 w-full" disabled={!current?.dates.length}>
                {(current?.dates || []).map((d) => <option key={d.date} value={d.date}>{fmtDate(d.date)} · {d.items} items</option>)}
              </select>
            </label>
            <label className="text-sm">
              <span className="block font-medium mb-1"><T en="Bench" hi="पीठ" /></span>
              <select value={needle ? "all" : bench} onChange={(e) => setBench(e.target.value)} className="h-10 px-3 w-full" disabled={!list || !!needle}>
                <option value="all">{t("All benches", "सभी पीठ")}</option>
                {(list?.benches || []).map((b, i) => <option key={i} value={String(i)}>{benchLabel(b, i)}</option>)}
              </select>
            </label>
            <label className="text-sm">
              <span className="block font-medium mb-1"><T en="Find a case, party or advocate" hi="केस, पक्षकार या वकील खोजें" /></span>
              <input value={find} onChange={(e) => setFind(e.target.value)} className="h-10 px-3 w-full" placeholder={t("Case number or name", "केस नंबर या नाम")} />
            </label>
          </form>

          {current && (
            <p className="text-sm text-muted">
              <T en={<>Source: <a className="link" href={current.source} target="_blank" rel="noopener noreferrer">{current.name}</a>. {current.note}</>}
                 hi={<>स्रोत: <a className="link" href={current.source} target="_blank" rel="noopener noreferrer">{current.name}</a>। {current.note}</>} />
              {list?.fetched && <> · <T en={`Fetched ${list.fetched.replace("T", " ")} IST`} hi={`लाया गया ${list.fetched.replace("T", " ")} IST`} /></>}
            </p>
          )}

          {current && !current.dates.length && (
            <p className="card p-5 text-ink-2"><T en="This court has not published a list for the days on hand, or the last fetch could not reach it." hi="इस अदालत ने उपलब्ध दिनों की सूची प्रकाशित नहीं की है, या पिछली बार सूची नहीं मिल सकी।" /></p>
          )}

          {list && (
            <p className="text-sm text-ink-2">
              <T en={`${items.length} of ${list.items.length} items`} hi={`${list.items.length} में से ${items.length} मामले`} />
            </p>
          )}

          {groups.map(([bi, rows]) => {
            const b = list?.benches[bi];
            return (
              <section key={bi} className="card overflow-hidden">
                <header className="px-4 py-3 border-b rule bg-panel-2">
                  <h2 className="font-medium">{b ? benchLabel(b, bi) : `Bench ${bi + 1}`}</h2>
                  {b?.judges?.length ? <p className="text-sm text-muted mt-0.5">{b.judges.join(" · ")}</p> : null}
                </header>
                <ol className="divide-y divide-[var(--line-2)]">
                  {rows.map((it) => (
                    <li key={`${it.b}-${it.n}-${it.c}`} className="px-4 py-3 grid gap-2 sm:grid-cols-[3.5rem_1fr]">
                      <div className="num text-sm text-muted">{it.n}</div>
                      <div className="min-w-0">
                        <div className="font-medium">
                          {it.cnr ? <Link href={`/track/?cnr=${it.cnr}`} className="link">{it.c}</Link> : it.c}
                          {it.s ? <span className="text-muted font-normal"> · {it.s}</span> : null}
                        </div>
                        {it.x?.length ? <p className="text-sm text-muted">with {it.x.join(", ")}</p> : null}
                        {it.p ? <p className="text-sm text-ink-2 mt-1">{it.p}</p> : null}
                        <div className="grid sm:grid-cols-2 gap-3 mt-2 text-sm">
                          <div>
                            <div className="text-xs text-muted mb-0.5"><T en="Petitioner / appellant" hi="याचिकाकर्ता / अपीलकर्ता" /></div>
                            <AdvList rows={it.pa} />
                          </div>
                          <div>
                            <div className="text-xs text-muted mb-0.5"><T en="Respondent" hi="प्रतिवादी" /></div>
                            <AdvList rows={it.ra} />
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
