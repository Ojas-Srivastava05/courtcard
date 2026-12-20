/** Read-only access to the High Court case database (Supabase / PostgREST).
 *  The publishable key only allows reads: row-level security permits SELECT and the two
 *  read functions below, nothing else. */
const URL = "https://plsygxqcnedjjcirflkv.supabase.co/rest/v1";
const KEY = "sb_publishable_lOeJBX03q9aY6_VMNQc-vg_p6nQOXxR";

/** Plain table read (row-level security allows SELECT): `rest("hc_cases?select=cnr&court=eq.10_8")`. */
export async function rest<T>(query: string): Promise<T> {
  const r = await fetch(`${URL}/${query}`, { headers: { apikey: KEY } });
  if (!r.ok) throw new Error(`${query.split("?")[0]}: ${r.status}`);
  return r.json();
}

export async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const r = await fetch(`${URL}/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: KEY, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  if (!r.ok) throw new Error(`${fn}: ${r.status}`);
  return r.json();
}

export type HcAdvocate = { id: number; court: string; name: string; slug: string; apps: number; w: number; l: number; p: number; first_year: number; last_year: number };
export type HcCourt = { code: string; name: string; slug: string };
export type HcCaseRow = { cnr: string; d: string | null; t: string; j: string; disp: string; o: string | null; side: string; n: number };
export type HcPeer = { slug: string; name: string; apps: number; n: number };
export type HcProfile = { advocate: HcAdvocate | null; court: HcCourt | null; cases: HcCaseRow[]; opponents: HcPeer[]; cocounsel: HcPeer[] };
export type HcCase = {
  case: { cnr: string; court: string; bench: string; decided: string | null; first_order: string | null; orders: number; title: string; judge: string; disposal: string; outcome: string | null };
  court: HcCourt;
  counsel: { slug: string; name: string; side: string; apps: number }[];
  pdf: { archive: string; off: number; len: number } | null;
} | null;

export const SIDE_LABEL: Record<string, string> = { p: "Petitioner / appellant side", r: "Respondent side", u: "Side not stated" };
export const HC_OUTCOME: Record<string, string> = { p: "Allowed", r: "Dismissed", h: "Partly allowed" };

/** Outcome from this advocate's side: favourable / unfavourable / partly / not scored. */
export function forSide(o: string | null, side: string): "fav" | "unf" | "part" | null {
  if (!o || side === "u") return null;
  if (o === "h") return "part";
  return o === side ? "fav" : "unf";
}

/** The open dataset keeps each order PDF inside a tar archive on S3, which allows ranged reads from any site. */
export const HC_BUCKET = "https://indian-high-court-judgments.s3.amazonaws.com/data/tar/";
export async function fetchOrderPdf(pdf: { archive: string; off: number; len: number }): Promise<Blob> {
  const r = await fetch(HC_BUCKET + pdf.archive, { headers: { Range: `bytes=${pdf.off}-${pdf.off + pdf.len - 1}` } });
  if (r.status !== 206 && r.status !== 200) throw new Error(`order: ${r.status}`);
  const b = await r.arrayBuffer();
  const head = new TextDecoder().decode(new Uint8Array(b.slice(0, 5)));
  if (head !== "%PDF-") throw new Error("the archive has changed since this case was read");
  return new Blob([b], { type: "application/pdf" });
}
