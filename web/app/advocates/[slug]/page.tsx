import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getIndex, getProfile } from "@/lib/data";
import ProfileView from "@/components/ProfileView";
import { STATIC_MIN } from "@/lib/links";

export function generateStaticParams() {
  return getIndex().filter((r) => r.apps >= STATIC_MIN).map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({ params }: PageProps<"/advocates/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = getProfile(slug);
  if (!p) return {};
  const description = `${p.name}: ${p.record.apps} appearances in reported judgments of the Supreme Court of India, ${p.first_year}–${p.last_year}.`;
  return {
    title: p.name,
    description,
    alternates: { canonical: `/advocates/${slug}/` },
    openGraph: { title: `${p.name} | Courtcard`, description, type: "profile", images: p.person?.photo ? [p.person.photo.src] : undefined },
  };
}

export default async function AdvocatePage({ params }: PageProps<"/advocates/[slug]">) {
  const { slug } = await params;
  const p = getProfile(slug);
  if (!p) notFound();
  const ld = {
    "@context": "https://schema.org", "@type": "Person", name: p.name, jobTitle: "Advocate",
    ...(p.person?.photo ? { image: p.person.photo.src } : {}),
    ...(p.person?.wiki ? { sameAs: [p.person.wiki, `https://www.wikidata.org/wiki/${p.person.wikidata}`] } : {}),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <ProfileView p={p} />
    </>
  );
}
