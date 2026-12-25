"use client";
/** A private tally of what happened at each hearing, filled in from the order sheets. Kept only in this browser. */
import { useEffect, useMemo, useState } from "react";
import { fmtDate } from "@/lib/fmt";
import { T, useT } from "@/lib/i18n";

const KEY = "cc-hearings";
type Row = { id: string; d: string; w: string; note: string };
const WHAT: [string, string, string][] = [
  ["heard", "Something moved forward (heard, evidence, order)", "काम आगे बढ़ा (सुनवाई, गवाही, आदेश)"],
  ["ours", "Adjourned: our side asked", "स्थगित: हमारे पक्ष ने माँगा"],
  ["oursabsent", "Our lawyer did not appear", "हमारे वकील पेश नहीं हुए"],
  ["other", "Adjourned: the other side asked or was absent", "स्थगित: दूसरे पक्ष ने माँगा या अनुपस्थित था"],
  ["court", "Not reached, or the court was not sitting", "नंबर नहीं आया या अदालत नहीं बैठी"],
  ["unknown", "Adjourned: the order does not say why", "स्थगित: आदेश में कारण नहीं लिखा"],
];
const label = (w: string) => WHAT.find((x) => x[0] === w) ?? WHAT[5];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function read(): Row[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((r) => r && typeof r.id === "string" && DATE.test(r.d) && typeof r.w === "string").map((r) => ({ ...r, note: String(r.note ?? "") })) : [];
  } catch { return []; }
}

export default function HearingDiary() {
  const t = useT();
  const [rows, setRows] = useState<Row[]>([]);
  const [d, setD] = useState("");
  const [w, setW] = useState("heard");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- saved hearings exist only in the browser
  useEffect(() => { setRows(read()); }, []);
  const save = (next: Row[]) => {
    const s = [...next].sort((a, b) => a.d.localeCompare(b.d));
    setRows(s);
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { setMsg(t("This browser is not letting the page save. Copy the summary before you leave.", "यह ब्राउज़र सेव नहीं करने दे रहा। जाने से पहले सारांश कॉपी कर लें।")); }
  };
  const count = useMemo(() => Object.fromEntries(WHAT.map(([k]) => [k, rows.filter((r) => r.w === k).length])), [rows]);
  const stalled = rows.length - (count.heard ?? 0);
  const ours = (count.ours ?? 0) + (count.oursabsent ?? 0);
  const copy = () => {
    const lines = [t("Hearings in my case", "मेरे केस की सुनवाइयाँ"), ...rows.map((r) => `${fmtDate(r.d)}: ${t(label(r.w)[1], label(r.w)[2])}${r.note ? ` (${r.note})` : ""}`), "",
      ...WHAT.filter(([k]) => count[k]).map(([k, en, hi]) => `${t(en, hi)}: ${count[k]}`)];
    navigator.clipboard.writeText(lines.join("\n")).then(() => setMsg(t("Copied. Paste it in a message to your lawyer.", "कॉपी हो गया। अपने वकील को संदेश में पेस्ट करें।")), () => setMsg(t("Copying was blocked by the browser.", "ब्राउज़र ने कॉपी नहीं करने दिया।")));
  };
  return (
    <div className="card p-4 sm:p-5">
      <form className="grid sm:grid-cols-[10rem_1fr] gap-3" onSubmit={(e) => {
        e.preventDefault();
        if (!DATE.test(d)) { setMsg(t("Enter the date of the hearing.", "सुनवाई की तारीख़ डालें।")); return; }
        save([...rows, { id: `${Date.now()}`, d, w, note: note.trim().slice(0, 200) }]);
        setD(""); setNote(""); setMsg("");
      }}>
        <label className="text-sm font-medium"><T en="Hearing date" hi="सुनवाई की तारीख़" /><input type="date" value={d} onChange={(e) => setD(e.target.value)} className="mt-1.5 h-11 px-3 w-full" /></label>
        <label className="text-sm font-medium"><T en="What the order sheet says" hi="ऑर्डर शीट में क्या लिखा है" />
          <select value={w} onChange={(e) => setW(e.target.value)} className="mt-1.5 h-11 px-3 w-full">{WHAT.map(([k, en, hi]) => <option key={k} value={k}>{t(en, hi)}</option>)}</select>
        </label>
        <label className="text-sm font-medium sm:col-span-2"><T en="Note (optional)" hi="नोट (वैकल्पिक)" /><input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} className="mt-1.5 h-11 px-3 w-full" placeholder={t("For example: witness was present but not examined", "जैसे: गवाह आया था पर गवाही नहीं हुई")} /></label>
        <button className="btn btn-primary justify-self-start h-11"><T en="Add hearing" hi="सुनवाई जोड़ें" /></button>
      </form>
      <p className="text-[13px] text-ink-2 mt-2 min-h-5" aria-live="polite">{msg}</p>
      {rows.length === 0 ? <p className="text-sm text-muted mt-1"><T en="No hearings added yet. Start with the latest one." hi="अभी कोई सुनवाई नहीं जोड़ी गई। सबसे हाल की सुनवाई से शुरू करें।" /></p> : (
        <>
          <div className="border-t rule pt-4 mt-1">
            <p className="text-ink leading-relaxed">
              <T en={<>Of <b>{rows.length}</b> hearing{rows.length === 1 ? "" : "s"}, <b>{count.heard ?? 0}</b> moved the case forward and <b>{stalled}</b> did not.{stalled > 0 && <> Our side accounts for <b>{ours}</b> of those{count.oursabsent ? <> (our lawyer was absent at {count.oursabsent})</> : null}, the other side for <b>{count.other}</b> and the court for <b>{count.court}</b>.</>}</>}
                 hi={<><b>{rows.length}</b> सुनवाइयों में से <b>{count.heard ?? 0}</b> में केस आगे बढ़ा और <b>{stalled}</b> में नहीं।{stalled > 0 && <> इनमें हमारे पक्ष की वजह से <b>{ours}</b>{count.oursabsent ? <> (हमारे वकील {count.oursabsent} में अनुपस्थित)</> : null}, दूसरे पक्ष से <b>{count.other}</b> और अदालत से <b>{count.court}</b>।</>}</>} />
            </p>
          </div>
          <ul className="mt-3 divide-y divide-[var(--line-2)] border-t rule">
            {rows.map((r) => (
              <li key={r.id} className="py-2.5 flex gap-3 text-sm">
                <span className="num text-muted shrink-0 w-24">{fmtDate(r.d)}</span>
                <span className="flex-1 break-words">{t(label(r.w)[1], label(r.w)[2])}{r.note && <span className="block text-muted">{r.note}</span>}</span>
                <button type="button" className="link text-accent shrink-0 self-start py-0.5" onClick={() => save(rows.filter((x) => x.id !== r.id))} aria-label={t(`Remove ${fmtDate(r.d)}`, `${fmtDate(r.d)} हटाएँ`)}><T en="Remove" hi="हटाएँ" /></button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn mt-4" onClick={copy}><T en="Copy summary" hi="सारांश कॉपी करें" /></button>
        </>
      )}
    </div>
  );
}
