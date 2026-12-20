export const pct = (x: number | null | undefined, d = 0) =>
  x === null || x === undefined ? "–" : `${(x * 100).toFixed(d)}%`;

/** Percentage points relative to baseline, signed. */
export const pts = (x: number | null | undefined, d = 1) => {
  if (x === null || x === undefined) return "–";
  const v = x * 100;
  const s = Math.abs(v).toFixed(d);
  if (Number(s) === 0) return "0.0";
  return v > 0 ? `+${s}` : `−${s}`;
};

export const ptsClass = (x: number | null | undefined) =>
  x === null || x === undefined ? "text-muted" : x > 0.02 ? "text-pos" : x < -0.02 ? "text-neg" : "text-ink-2";

/** favourable / unfavourable / partly favourable */
export const recStr = (w: number, l: number, p: number) => `${w} / ${l} / ${p}`;

export const SIDE_LABEL: Record<string, string> = {
  pet: "Appellant / Petitioner",
  res: "Respondent",
  unk: "Not stated",
};

export const RESULT_LABEL: Record<string, string> = {
  W: "Favourable",
  L: "Unfavourable",
  D: "Partly favourable",
  "-": "Not scored",
};

export const OUTCOME_LABEL: Record<string, string> = {
  pet_win: "Allowed",
  res_win: "Dismissed",
  partial: "Partly allowed",
  remand: "Remanded",
  other: "Disposed / other",
};

export function fmtDate(d: string) {
  const [y, m, day] = d.split("-");
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m) - 1];
  return `${Number(day)} ${mon} ${y}`;
}

/** "High Court for State of Telangana" / "PATNA HIGH COURT" -> "Telangana" / "Patna" */
export function courtShort(n: string) {
  let s = n.trim().replace(/^(the\s+)?high\s+court\s+(of|for)\s+(the\s+)?(state\s+of\s+)?/i, "").replace(/\s+high\s+court\b.*$/i, "").split(" at ")[0].trim();
  if (s === s.toUpperCase() || s === s.toLowerCase()) s = s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bAnd\b/g, "and");
  return s;
}
