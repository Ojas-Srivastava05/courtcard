import type { Metadata } from "next";
import { Suspense } from "react";
import ClientProfile from "@/components/ClientProfile";

export const metadata: Metadata = { title: "Advocate", robots: { index: false } };

export default function AdvocateLongTail() {
  return (
    <Suspense fallback={<div className="max-w-6xl mx-auto px-5 py-16 text-muted">Loading…</div>}>
      <ClientProfile />
    </Suspense>
  );
}
