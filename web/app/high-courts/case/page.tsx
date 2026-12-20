import { Suspense } from "react";
import type { Metadata } from "next";
import HcCaseView from "@/components/HcCaseView";

export const metadata: Metadata = { title: "High Court case" };

export default function Page() {
  return <Suspense fallback={<div className="max-w-6xl mx-auto px-5 py-16 text-muted">Loading…</div>}><HcCaseView /></Suspense>;
}
