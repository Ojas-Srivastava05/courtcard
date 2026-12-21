/** Cases a visitor saved on /track/, kept only in this browser (localStorage). Nothing is sent anywhere. */
import { useSyncExternalStore } from "react";

export type Saved = { cnr: string; title: string; court: string; decided: string | null; orders: number; savedAt: string };
const KEY = "cc-saved-cases";
const EVT = "cc-saved";
let cacheRaw: string | null = null;
let cacheVal: Saved[] = [];
const EMPTY: Saved[] = [];

function read(): Saved[] {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { /* storage blocked */ }
  if (raw === cacheRaw) return cacheVal;
  cacheRaw = raw;
  try { cacheVal = raw ? (JSON.parse(raw) as Saved[]).filter((x) => x && typeof x.cnr === "string") : []; } catch { cacheVal = []; }
  return cacheVal;
}
function write(v: Saved[]) {
  try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* storage full or blocked */ }
  window.dispatchEvent(new Event(EVT));
}
function subscribe(cb: () => void) {
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener(EVT, cb); window.removeEventListener("storage", cb); };
}

export const useSaved = () => useSyncExternalStore(subscribe, read, () => EMPTY);
export const saveCase = (s: Saved) => write([s, ...read().filter((x) => x.cnr !== s.cnr)]);
export const removeCase = (cnr: string) => write(read().filter((x) => x.cnr !== cnr));
/** Record what the visitor has now seen (latest order date and count). */
export const markSeen = (cnr: string, decided: string | null, orders: number) =>
  write(read().map((x) => (x.cnr === cnr ? { ...x, decided, orders } : x)));
