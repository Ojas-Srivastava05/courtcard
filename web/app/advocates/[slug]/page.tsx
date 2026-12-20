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
  return {
    title: p.name,
    description: `${p.name}: ${p.record.apps} appearances in reported judgments of the Supreme Court of India, ${p.first_year}–${p.last_year}.`,
  };
}

export default async function AdvocatePage({ params }: PageProps<"/advocates/[slug]">) {
  const { slug } = await params;
  const p = getProfile(slug);
  if (!p) notFound();
  return <ProfileView p={p} />;
}
