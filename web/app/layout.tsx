import type { Metadata } from "next";
import Link from "next/link";
import { Source_Serif_4, Inter } from "next/font/google";
import Search from "@/components/Search";
import "./globals.css";
import summary from "@/data/summary.json";
import hcSummary from "@/data/hc_summary.json";

const serif = Source_Serif_4({ variable: "--font-serif", subsets: ["latin"], weight: ["500", "600", "700"] });
const body = Inter({ variable: "--font-body", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Courtcard: Supreme Court of India Advocate Records", template: "%s | Courtcard" },
  description:
    "A public record of advocate appearances and case outcomes in reported judgments of the Supreme Court of India since 1950 and in the High Courts, with outcomes measured against a side-adjusted baseline.",
  metadataBase: new URL("https://ojas-srivastava05.github.io/courtcard/"),
  openGraph: { siteName: "Courtcard", type: "website", locale: "en_IN" },
  twitter: { card: "summary" },
  alternates: { types: { "application/rss+xml": "https://ojas-srivastava05.github.io/courtcard/feed.xml" } },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${serif.variable} ${body.variable} antialiased`}>
      <body className="min-h-screen flex flex-col">
        <div className="bg-accent text-white/85 text-xs">
          <div className="max-w-6xl mx-auto px-5 py-1.5 flex justify-between">
            <span>Supreme Court of India 1950–today · High Courts</span>
            <span className="hidden sm:inline">An independent public-record database</span>
          </div>
        </div>
        <header className="bg-panel border-b rule sticky top-0 z-20">
          <div className="max-w-6xl mx-auto px-5 h-16 flex items-center gap-8">
            <Link href="/" className="flex items-baseline gap-2">
              <span className="serif text-2xl font-bold tracking-tight text-ink">Courtcard</span>
            </Link>
            <nav className="hidden md:flex gap-6 text-sm font-medium text-ink-2">
              <Link href="/rankings/" className="hover:text-accent">Rankings</Link>
              <Link href="/judgments/" className="hover:text-accent">Judgments</Link>
              <Link href="/high-courts/" className="hover:text-accent">High Courts</Link>
              <Link href="/insights/" className="hover:text-accent">Insights</Link>
              <Link href="/compare/" className="hover:text-accent">Compare advocates</Link>
              <Link href="/methodology/" className="hover:text-accent">Methodology</Link>
              <Link href="/about/" className="hover:text-accent">About</Link>
            </nav>
            <div className="ml-auto w-full max-w-xs">
              <Search />
            </div>
          </div>
          <nav className="md:hidden border-t rule flex gap-5 px-5 h-10 items-center text-sm font-medium text-ink-2 overflow-x-auto whitespace-nowrap">
            <Link href="/rankings/">Rankings</Link>
            <Link href="/judgments/">Judgments</Link>
            <Link href="/high-courts/">High Courts</Link>
            <Link href="/insights/">Insights</Link>
            <Link href="/compare/">Compare</Link>
            <Link href="/methodology/">Methodology</Link>
            <Link href="/about/">About</Link>
          </nav>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t rule mt-20 bg-panel">
          <div className="max-w-6xl mx-auto px-5 py-10 text-xs text-muted grid gap-6 md:grid-cols-3">
            <div>
              <div className="serif text-lg font-semibold text-ink mb-2">Courtcard</div>
              <p>
                An independent statistical record of appearances in reported judgments of the Supreme Court of India ({summary.years[0]}–{summary.years[1]})
                and in High Court cases. Not affiliated with any court or Bar body. It does not assess professional competence and is not legal advice.
              </p>
            </div>
            <div className="grid gap-1.5 content-start">
              <Link href="/rankings/" className="hover:text-ink">Rankings</Link>
              <Link href="/high-courts/" className="hover:text-ink">High Courts</Link>
              <Link href="/compare/" className="hover:text-ink">Compare advocates</Link>
              <Link href="/methodology/" className="hover:text-ink">Methodology</Link>
              <Link href="/judgments/" className="hover:text-ink">Judgments</Link>
              <Link href="/insights/" className="hover:text-ink">Insights</Link>
              <Link href="/open-data/" className="hover:text-ink">Open data</Link>
              <Link href="/about/" className="hover:text-ink">About &amp; corrections</Link>
              <Link href="/privacy/" className="hover:text-ink">Privacy</Link>
              <Link href="/terms/" className="hover:text-ink">Terms of use</Link>
              <a href="https://ojas-srivastava05.github.io/courtcard/feed.xml" className="hover:text-ink">RSS: new judgments</a>
            </div>
            <p>
              Sources: &ldquo;Indian Supreme Court Judgments&rdquo; and &ldquo;Indian High Court Judgments&rdquo;, AWS Open Data Registry
              (CC-BY-4.0), from the eCourts portals. Every figure links to the underlying record.
              <br /><br />Updated automatically every night. Last update {summary.generated}
              {" "}({summary.judgments.toLocaleString("en-IN")} Supreme Court judgments, {hcSummary.cases.toLocaleString("en-IN")} High Court cases).
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
