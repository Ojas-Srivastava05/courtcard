import { Suspense } from "react";
import type { Metadata } from "next";
import HcCounsel from "@/components/HcCounsel";

export const metadata: Metadata = { title: "High Court advocate" };

export default function Page() {
  return <Suspense fallback={<div className="max-w-6xl mx-auto px-5 py-16 text-muted">Loading…</div>}><HcCounsel /></Suspense>;
}
