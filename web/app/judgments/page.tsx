import type { Metadata } from "next";
import fs from "node:fs";
import path from "node:path";
import summary from "@/data/summary.json";
import JudgmentSearch, { type JRow } from "@/components/JudgmentSearch";

export const metadata: Metadata = { title: "Judgments", description: "Search every reported judgment of the Supreme Court of India since 1950 and see who argued it." };

export default function Page() {
  // The newest judgments are part of the page; the full index (newest first) loads in the background for search.
  const all: JRow[] = JSON.parse(fs.readFileSync(path.join(process.cwd(), "public/data/cases.json"), "utf8"));
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-5 py-9">
      <h1 className="serif text-3xl sm:text-4xl font-semibold">Supreme Court judgments</h1>
      <p className="text-ink-2 mt-3 mb-7 max-w-[68ch]">
        All {summary.judgments.toLocaleString("en-IN")} reported judgments from {summary.years[0]} to {summary.years[1]}, each with the advocates
        who appeared for every side and a link to the official text. New judgments are added every night.
      </p>
      <JudgmentSearch areas={summary.areas} years={summary.years as [number, number]} initial={all.slice(0, 50)} total={all.length} />
    </div>
  );
}
