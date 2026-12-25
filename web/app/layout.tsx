import type { Metadata } from "next";
import Link from "next/link";
import { IBM_Plex_Serif, IBM_Plex_Sans, IBM_Plex_Sans_Devanagari } from "next/font/google";
import Search from "@/components/Search";
import NavLinks from "@/components/NavLinks";
import GuideLauncher from "@/components/GuideLauncher";
import { FEATURES } from "@/lib/features";
import { LangToggle } from "@/lib/i18n";
import "./globals.css";
import summary from "@/data/summary.json";
import hcSummary from "@/data/hc_summary.json";

const serif = IBM_Plex_Serif({ variable: "--font-serif", subsets: ["latin"], weight: ["500", "600"], display: "swap" });
const body = IBM_Plex_Sans({ variable: "--font-body", subsets: ["latin"], weight: ["400", "500", "600"], display: "swap" });
// Hindi pages only: not preloaded, so the browser downloads it only when Devanagari text is shown.
const deva = IBM_Plex_Sans_Devanagari({ variable: "--font-deva", subsets: ["devanagari"], weight: ["400", "500", "600"], display: "swap", preload: false });

export const metadata: Metadata = {
  title: { default: "Courtcard: Advocate records from the Supreme Court and High Courts of India", template: "%s | Courtcard" },
  description:
    "A public record of advocate appearances and case outcomes in reported judgments of the Supreme Court of India since 1950 and in the High Courts, with outcomes measured against a side-adjusted baseline.",
  metadataBase: new URL("https://ojas-srivastava05.github.io/courtcard/"),
  openGraph: { siteName: "Courtcard", type: "website", locale: "en_IN" },
  twitter: { card: "summary" },
  alternates: { types: { "application/rss+xml": "https://ojas-srivastava05.github.io/courtcard/feed.xml" } },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${serif.variable} ${body.variable} ${deva.variable} antialiased`}>
      <body className="min-h-screen flex flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 btn">Skip to content</a>
        <header className="bg-panel border-b rule sticky top-0 z-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-5 h-14 flex items-center gap-4 lg:gap-5">
            <Link href="/" className="shrink-0 flex items-center gap-2" aria-label="Courtcard home">
              <span aria-hidden className="w-6 h-6 rounded-[2px] bg-accent text-white grid place-items-center serif text-sm font-semibold">C</span>
              <span className="serif text-[1.35rem] font-semibold tracking-tight text-ink">Courtcard</span>
            </Link>
            <nav className="hidden xl:flex gap-4 text-sm text-ink-2" aria-label="Main">
              <NavLinks className="hover:text-accent py-4" />
            </nav>
            <div className="ml-auto flex-1 min-w-0 max-w-xs">
              <Search />
            </div>
            <LangToggle />
          </div>
          <nav className="xl:hidden border-t rule flex gap-5 px-4 sm:px-5 h-10 items-center text-sm text-ink-2 overflow-x-auto whitespace-nowrap [scrollbar-width:none]" aria-label="Main">
            <NavLinks className="hover:text-accent py-2 shrink-0" />
          </nav>
        </header>
        <main id="main" className="flex-1 min-w-0">{children}</main>
        {FEATURES.guide && <GuideLauncher floating />}
        <footer className="border-t rule mt-16 bg-panel">
          <div className="max-w-6xl mx-auto px-4 sm:px-5 py-10 text-[13px] text-muted grid gap-8 md:grid-cols-3">
            <div>
              <div className="serif text-lg font-semibold text-ink mb-2">Courtcard</div>
              <p>
                A free, independent record of appearances in reported judgments of the Supreme Court of India ({summary.years[0]}–{summary.years[1]})
                and in High Court cases. Not affiliated with any court or Bar body. It does not assess professional competence and is not legal advice.
              </p>
            </div>
            <div className="grid gap-1.5 content-start">
              <Link href="/find/" className="hover:text-ink">Find advocates for a kind of case</Link>
              <Link href="/track/" className="hover:text-ink">Track a case</Link>
              <Link href="/case-time/" className="hover:text-ink">How long cases take</Link>
              <Link href="/delay/" className="hover:text-ink">Is my case being delayed?</Link>
              <Link href="/standings/" className="hover:text-ink">Court standings</Link>
              <Link href="/cause-lists/" className="hover:text-ink">Cause lists</Link>
              {FEATURES.guide && <Link href="/guide/" className="hover:text-ink">Guide: which court, what next</Link>}
              <Link href="/help/" className="hover:text-ink">Help: court records in plain words</Link>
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
