/** Portrait (free-licence photo from Wikimedia Commons) or an initials monogram.
 *  No photo is ever generated: an advocate without a free-licence portrait gets initials. */
export type Photo = { src: string; page?: string; author?: string; license?: string } | null | undefined;

function initials(name: string) {
  const t = name.replace(/[^A-Za-z .]/g, " ").split(/[\s.]+/).filter(Boolean);
  if (!t.length) return "?";
  return (t[0][0] + (t.length > 1 ? t[t.length - 1][0] : "")).toUpperCase();
}

function hue(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
}

export default function Avatar({ name, photo, size = 40, className = "" }: { name: string; photo?: Photo | string; size?: number; className?: string }) {
  const src = typeof photo === "string" ? photo : photo?.src;
  const style = { width: size, height: size, minWidth: size };
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={`Portrait of ${name}`} loading="lazy" referrerPolicy="no-referrer"
        className={`rounded-full object-cover object-top bg-panel-2 border rule ${className}`} style={style} />
    );
  }
  const h = hue(name);
  return (
    <span aria-hidden className={`inline-flex items-center justify-center rounded-full font-semibold select-none ${className}`}
      style={{ ...style, fontSize: size * 0.38, background: `hsl(${h} 30% 90%)`, color: `hsl(${h} 35% 28%)`, letterSpacing: "0.02em" }}>
      {initials(name)}
    </span>
  );
}

export function PhotoCredit({ photo }: { photo: Photo }) {
  if (!photo) return null;
  return (
    <p className="text-[11px] text-muted mt-2">
      Photo: {photo.author} · <a className="link" href={photo.page} target="_blank" rel="noopener noreferrer">{photo.license}, via Wikimedia Commons</a>
    </p>
  );
}
