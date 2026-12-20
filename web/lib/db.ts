/** Read-only access to the High Court case database (Supabase / PostgREST).
 *  The publishable key only allows reads: row-level security permits SELECT and the two
 *  read functions below, nothing else. */
const URL = "https://plsygxqcnedjjcirflkv.supabase.co/rest/v1";
const KEY = "sb_publishable_lOeJBX03q9aY6_VMNQc-vg_p6nQOXxR";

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
} | null;

export const SIDE_LABEL: Record<string, string> = { p: "Petitioner / appellant side", r: "Respondent side", u: "Side not stated" };
export const HC_OUTCOME: Record<string, string> = { p: "Allowed", r: "Dismissed", h: "Partly allowed" };

/** Outcome from this advocate's side: favourable / unfavourable / partly / not scored. */
export function forSide(o: string | null, side: string): "fav" | "unf" | "part" | null {
  if (!o || side === "u") return null;
  if (o === "h") return "part";
  return o === side ? "fav" : "unf";
}
