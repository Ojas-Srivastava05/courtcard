"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

/** Guide endpoint (AWS Lambda Function URL), fixed at build time. Unset: the guide shows legal-aid contacts only. */
const ENDPOINT = process.env.NEXT_PUBLIC_GUIDE_URL || "";
const STORE = "courtcard-guide-v1";
const MAX_CHARS = 700;
/** Who processes the messages. Keep in step with the backend's provider (infra/guide/deploy.sh). */
const PROCESSOR = "Messages are processed by Google's Gemini API to write a reply and are not stored by Courtcard.";

type Advocate = { name: string; court: string; href: string; cases: number; cases_label: string; total: number; years: string; tags: string[]; basis?: string };
type Aid = { label: string; value: string };
type Turn = { role: "user" | "assistant"; text: string; advocates?: Advocate[]; status?: string };

const DEFAULT_NOTE =
  "Not a recommendation. Courtcard lists advocates by how many recorded cases they have, not by quality or results. Check an advocate yourself (Bar Council enrolment, experience with your kind of case, fees in writing) before engaging anyone.";
const DEFAULT_AID: Aid[] = [
  { label: "NALSA free legal aid helpline", value: "15100" },
  { label: "District Legal Services Authority", value: "office in your district court complex" },
  { label: "State Legal Services Authority", value: "nalsa.gov.in/lsams" },
];
const STARTERS = [
  "My landlord is not returning my security deposit",
  "My brother was arrested and the sessions court rejected bail",
  "मेरे पति दहेज के लिए परेशान करते हैं, मैं क्या करूँ?",
  "I want to appeal my service termination",
];

export default function GuideChat({ compact = false }: { compact?: boolean }) {
  // The conversation lives in this browser tab only (sessionStorage), never on the server. The panel mounts only
  // in the browser, so it can restore a conversation at once; the full page is prerendered and starts empty.
  const [turns, setTurns] = useState<Turn[]>(() => {
    if (!compact || typeof window === "undefined") return [];
    try { return JSON.parse(sessionStorage.getItem(STORE) || "[]"); } catch { return []; }
  });
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(DEFAULT_NOTE);
  const [aid, setAid] = useState<Aid[]>(DEFAULT_AID);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { sessionStorage.setItem(STORE, JSON.stringify(turns)); } catch {}
    end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [turns, busy]);

  async function send(text: string) {
    const t = text.trim().slice(0, MAX_CHARS);
    if (!t || busy || !ENDPOINT) return;
    const next: Turn[] = [...turns, { role: "user", text: t }];
    setTurns(next);
    setDraft("");
    setBusy(true);
    try {
      const r = await fetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.filter((m) => !m.status || m.status === "ok").map(({ role, text }) => ({ role, text })) }),
      });
      const d = await r.json().catch(() => null);
      if (d?.note) setNote(d.note);
      if (Array.isArray(d?.aid)) setAid(d.aid);
      setTurns([...next, { role: "assistant", text: d?.reply || "The guide did not respond. Please try again.", advocates: d?.advocates || [], status: d?.status || "error" }]);
    } catch {
      setTurns([...next, { role: "assistant", text: "Could not reach the guide. Check your connection and try again.", status: "error" }]);
    } finally {
      setBusy(false);
    }
  }

  const reset = () => { setTurns([]); try { sessionStorage.removeItem(STORE); } catch {} };

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className={`flex-1 min-h-0 overflow-y-auto ${compact ? "px-4 py-4" : "py-2"}`} aria-live="polite">
        {turns.length === 0 && (
          <div className="text-sm text-ink-2 space-y-3">
            <p>
              Describe your problem in your own words, in English or Hindi. The guide suggests which kind of court usually hears it, the general next
              step, and advocates with the most recorded cases in that court. It is general information, not legal advice.
            </p>
            {ENDPOINT ? (
              <div className="flex flex-wrap gap-2">
                {STARTERS.map((s) => (
                  <button key={s} type="button" onClick={() => send(s)} className="btn text-left whitespace-normal !text-[13px] !font-normal">{s}</button>
                ))}
              </div>
            ) : (
              <p className="card p-3 text-muted">The guide is not switched on for this copy of the site. For free legal help, use the contacts below.</p>
            )}
          </div>
        )}
        <div className="space-y-4">
          {turns.map((m, i) => (m.role === "user" ? (
            <div key={i} className="flex justify-end">
              <div className="bg-accent text-white rounded-[3px] px-3 py-2 text-sm max-w-[85%] whitespace-pre-wrap break-words">{m.text}</div>
            </div>
          ) : (
            <div key={i} className="max-w-[95%]">
              <Reply text={m.text} />
              {m.advocates && m.advocates.length > 0 && <AdvocateList list={m.advocates} />}
            </div>
          )))}
          {busy && <div className="text-sm text-muted">The guide is writing…</div>}
          <div ref={end} />
        </div>
      </div>

      <div className={`border-t rule bg-panel ${compact ? "px-4 py-3" : "pt-3"}`}>
        <details className="text-[12px] text-muted mb-2">
          <summary className="cursor-pointer select-none"><span className="font-medium text-ink-2">Not a recommendation.</span> Free legal aid: call <b className="text-ink-2">15100</b></summary>
          <p className="mt-1.5">{note}</p>
          <ul className="mt-1.5 space-y-0.5">{aid.map((a) => <li key={a.label}>{a.label}: <span className="text-ink-2">{a.value}</span></li>)}</ul>
          <p className="mt-1.5">
            Privacy: Courtcard does not store or log your messages; it keeps only anonymous daily counters to limit use. Please leave out names,
            phone numbers and case numbers.
          </p>
        </details>
        <p className="text-[11px] text-muted mb-1.5">{PROCESSOR}</p>
        <form onSubmit={(e) => { e.preventDefault(); send(draft); }} className="flex gap-2 items-end">
          <label htmlFor={compact ? "guide-input-c" : "guide-input"} className="sr-only">Describe your problem</label>
          <textarea
            id={compact ? "guide-input-c" : "guide-input"} value={draft} maxLength={MAX_CHARS} rows={2} disabled={!ENDPOINT}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(draft); } }}
            placeholder={ENDPOINT ? "Describe your problem… / अपनी समस्या लिखें…" : "Guide not available"}
            className="flex-1 min-w-0 border rule rounded-[3px] px-3 py-2 text-[16px] sm:text-sm bg-panel resize-none"
          />
          <div className="flex flex-col gap-1.5">
            <button type="submit" className="btn btn-primary" disabled={busy || !draft.trim() || !ENDPOINT}>Send</button>
            {turns.length > 0 && <button type="button" onClick={reset} className="text-[12px] text-muted hover:text-ink">New chat</button>}
          </div>
        </form>
      </div>
    </div>
  );
}

/** The model is asked for plain text with optional "- " bullet lines; render exactly that, nothing else. */
function Reply({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <div className="text-sm text-ink leading-relaxed space-y-2 break-words">
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*[-•*]\s+/.test(l))) {
          return <ul key={i} className="list-disc pl-5 space-y-0.5">{lines.map((l, j) => <li key={j}>{l.replace(/^\s*[-•*]\s+/, "")}</li>)}</ul>;
        }
        return <p key={i} className="whitespace-pre-wrap">{b}</p>;
      })}
    </div>
  );
}

function AdvocateList({ list }: { list: Advocate[] }) {
  return (
    <div className="mt-3 card">
      <div className="px-3 py-2 border-b rule text-[12px] text-muted">
        From Courtcard&rsquo;s records: {list[0].basis || "recorded cases"}. Listed by number of recorded cases, not quality. <b className="text-ink-2">Not a recommendation.</b>
      </div>
      <ul className="divide-y divide-[var(--line-2)]">
        {list.map((a) => (
          <li key={a.href} className="px-3 py-2 text-sm">
            <Link href={a.href} className="link font-medium text-accent hover:underline">{a.name}</Link>
            <div className="text-[12px] text-muted">
              {a.court} · <span className="num">{a.cases.toLocaleString("en-IN")}</span> {a.cases_label}
              {a.total !== a.cases && <> (<span className="num">{a.total.toLocaleString("en-IN")}</span> in all)</>} · {a.years}
              {a.tags.length > 0 && <> · {a.tags.join(", ")}</>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
