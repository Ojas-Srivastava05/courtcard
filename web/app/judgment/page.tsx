import { Suspense } from "react";
import type { Metadata } from "next";
import JudgmentView from "@/components/JudgmentView";

export const metadata: Metadata = { title: "Judgment" };

export default function Page() {
  return <Suspense fallback={<div className="max-w-5xl mx-auto px-5 py-16 text-muted">Loading…</div>}><JudgmentView /></Suspense>;
}
