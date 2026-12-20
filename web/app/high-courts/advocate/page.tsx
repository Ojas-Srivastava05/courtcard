import { Suspense } from "react";
import type { Metadata } from "next";
import HcProfile from "@/components/HcProfile";

export const metadata: Metadata = { title: "High Court advocate | Courtcard", robots: { index: false } };

export default function Page() {
  return <Suspense fallback={<div className="max-w-6xl mx-auto px-5 py-16 text-muted">Loading…</div>}><HcProfile /></Suspense>;
}
