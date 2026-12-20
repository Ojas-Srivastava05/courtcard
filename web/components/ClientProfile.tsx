"use client";
import { asset } from "@/lib/links";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Profile } from "@/lib/data";
import ProfileView from "@/components/ProfileView";

/** Renders profiles that are not prebuilt (fewer appearances) from /data/adv/<id>.json. */
export default function ClientProfile() {
  const id = useSearchParams().get("id");
  const [p, setP] = useState<Profile | null | "missing">(null);
  useEffect(() => {
    if (!id || !/^[a-z0-9-]+$/.test(id)) { setP("missing"); return; }
    fetch(asset(`/data/adv/${id}.json`)).then((r) => (r.ok ? r.json() : "missing")).then((d) => {
      setP(d);
      if (d !== "missing") document.title = `${d.name} | Courtcard`;
    });
  }, [id]);
  if (p === null) return <div className="max-w-6xl mx-auto px-5 py-16 text-muted">Loading…</div>;
  if (p === "missing") return <div className="max-w-6xl mx-auto px-5 py-16"><h1 className="serif text-3xl font-semibold">Advocate not found</h1></div>;
  return <ProfileView p={p} />;
}
