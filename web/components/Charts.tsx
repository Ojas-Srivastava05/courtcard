/** Small dependency-free SVG charts, styled with the site's CSS variables. */
type P = { x: number; y: number | null };

const W = 720, H = 220, L = 44, R = 12, T = 14, B = 28;

function scale(d0: number, d1: number, r0: number, r1: number) {
  return (v: number) => r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0);
}

function Axis({ x0, x1, y0, y1, fmt, ticks }: { x0: number; x1: number; y0: number; y1: number; fmt: (v: number) => string; ticks: number[] }) {
  const sx = scale(x0, x1, L, W - R), sy = scale(y0, y1, H - B, T);
  const xt: number[] = [];
  for (let x = Math.ceil(x0 / 10) * 10; x <= x1; x += 10) xt.push(x);
  return (
    <g fontSize="11" fill="var(--muted)">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={sy(t)} y2={sy(t)} stroke="var(--line)" />
          <text x={L - 6} y={sy(t) + 4} textAnchor="end">{fmt(t)}</text>
        </g>
      ))}
      {xt.map((x) => <text key={x} x={sx(x)} y={H - 8} textAnchor="middle">{x}</text>)}
    </g>
  );
}

export function BarChart({ data, label, fmt = (v) => String(v) }: { data: P[]; label: string; fmt?: (v: number) => string }) {
  const xs = data.map((d) => d.x), max = Math.max(...data.map((d) => d.y ?? 0));
  const top = Math.ceil(max / 500) * 500 || max;
  const sx = scale(Math.min(...xs) - 0.5, Math.max(...xs) + 0.5, L, W - R), sy = scale(0, top, H - B, T);
  const bw = Math.max(1, (W - L - R) / data.length - 1.5);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="w-full h-auto">
      <Axis x0={Math.min(...xs)} x1={Math.max(...xs)} y0={0} y1={top} fmt={fmt} ticks={[0, top / 2, top]} />
      {data.map((d) => d.y !== null && (
        <rect key={d.x} x={sx(d.x) - bw / 2} y={sy(d.y)} width={bw} height={H - B - sy(d.y)} fill="var(--accent)" rx="1">
          <title>{`${d.x}: ${fmt(d.y)}`}</title>
        </rect>
      ))}
    </svg>
  );
}

export function LineChart({ data, label, y0 = 0, y1, fmt = (v) => String(v), refLine, color = "var(--accent)" }:
  { data: P[]; label: string; y0?: number; y1: number; fmt?: (v: number) => string; refLine?: number; color?: string }) {
  const xs = data.map((d) => d.x);
  const x0 = Math.min(...xs), x1 = Math.max(...xs);
  const sx = scale(x0, x1, L, W - R), sy = scale(y0, y1, H - B, T);
  const pts = data.filter((d) => d.y !== null) as { x: number; y: number }[];
  const path = pts.map((d, i) => `${i ? "L" : "M"}${sx(d.x).toFixed(1)},${sy(d.y).toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="w-full h-auto">
      <Axis x0={x0} x1={x1} y0={y0} y1={y1} fmt={fmt} ticks={[y0, (y0 + y1) / 2, y1]} />
      {refLine !== undefined && <line x1={L} x2={W - R} y1={sy(refLine)} y2={sy(refLine)} stroke="var(--ink)" strokeDasharray="4 4" opacity="0.5" />}
      <path d={path} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" />
      {pts.map((d) => <circle key={d.x} cx={sx(d.x)} cy={sy(d.y)} r="6" fill="transparent"><title>{`${d.x}: ${fmt(d.y)}`}</title></circle>)}
    </svg>
  );
}

const PALETTE = ["#1f3a5f", "#3f6e9a", "#7a9cc0", "#b5c7db", "#8a6d3b", "#b89a64", "#d9c39b", "#5b7f63", "#93b39a", "#a3a3a3", "#6b6b6b"];

export function StackedShare({ rows, keys }: { rows: { label: string; v: Record<string, number> }[]; keys: string[] }) {
  return (
    <div>
      <div className="space-y-2">
        {rows.map((r) => {
          const tot = keys.reduce((s, k) => s + (r.v[k] ?? 0), 0) || 1;
          return (
            <div key={r.label} className="flex items-center gap-3">
              <span className="w-12 text-xs text-muted num">{r.label}s</span>
              <div className="flex-1 flex h-5 rounded overflow-hidden">
                {keys.map((k, i) => (r.v[k] ?? 0) > 0 && (
                  <div key={k} style={{ width: `${((r.v[k] ?? 0) / tot) * 100}%`, background: PALETTE[i % PALETTE.length] }} title={`${k}: ${Math.round(((r.v[k] ?? 0) / tot) * 100)}%`} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-4 text-xs text-muted">
        {keys.map((k, i) => <span key={k} className="inline-flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded-sm" style={{ background: PALETTE[i % PALETTE.length] }} />{k}</span>)}
      </div>
    </div>
  );
}
