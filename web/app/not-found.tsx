import Link from "next/link";

export default function NotFound() {
  return (
    <div className="max-w-3xl mx-auto px-5 py-24 text-center">
      <div className="eyebrow">404</div>
      <h1 className="serif text-4xl font-semibold mt-2">This page is not on the record</h1>
      <p className="text-muted mt-3">The link may be old, or the profile may have been renamed after a correction.</p>
      <div className="flex justify-center gap-3 mt-8">
        <Link className="btn" href="/">Home</Link>
        <Link className="btn" href="/judgments/">Search judgments</Link>
        <Link className="btn" href="/rankings/">Advocates</Link>
      </div>
    </div>
  );
}
