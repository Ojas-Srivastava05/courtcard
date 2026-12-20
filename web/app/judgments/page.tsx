import type { Metadata } from "next";
import summary from "@/data/summary.json";
import JudgmentSearch from "@/components/JudgmentSearch";

export const metadata: Metadata = { title: "Judgments", description: "Search every reported judgment of the Supreme Court of India since 1950 and see who argued it." };

export default function Page() {
  return (
    <div className="max-w-6xl mx-auto px-5 py-10">
      <div className="eyebrow">Supreme Court of India · {summary.years[0]}–{summary.years[1]}</div>
      <h1 className="serif text-4xl font-semibold mt-1">Judgments</h1>
      <p className="text-ink-2 mt-3 mb-8 max-w-3xl">
        All {summary.judgments.toLocaleString("en-IN")} reported judgments, each with the advocates who appeared for every side and a link to the
        official text. New judgments are added every night.
      </p>
      <JudgmentSearch areas={summary.areas} years={summary.years as [number, number]} />
    </div>
  );
}
