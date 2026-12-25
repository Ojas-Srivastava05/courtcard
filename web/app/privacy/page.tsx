import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy" };

export default function Page() {
  return (
    <article className="max-w-3xl mx-auto px-5 py-10 leading-relaxed">
      <div className="eyebrow">Privacy</div>
      <h1 className="serif text-4xl font-semibold mt-1 mb-6">Privacy notice</h1>
      <h2 className="serif text-xl font-semibold mt-6 mb-2">Visitors</h2>
      <p>Courtcard has no accounts, no cookies, no analytics and no advertising. Pages are static files served by GitHub Pages, which may keep
        standard server logs under <a className="link" href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement" target="_blank" rel="noopener noreferrer">GitHub&rsquo;s privacy statement</a>.
        Portraits load from Wikimedia servers.</p>
      <p className="mt-3">If you use the guide, the messages you type are sent to Courtcard&rsquo;s guide service and processed by Google&rsquo;s Gemini API
        to write a reply. Courtcard does not store the conversation. The service keeps only daily counters (message counts and spend) and a
        salted hash of the visitor&rsquo;s IP that changes every day, used to apply a daily limit. Do not include names, phone numbers, addresses
        or other personal details in a guide message.</p>
      <p className="mt-3">The hearing diary on the delay page saves what you type in your own browser, and the date you enter on the case times page is
        not saved at all. Neither is sent to Courtcard. Remove the entries, or clear this site&rsquo;s data in your browser, to delete the diary.</p>
      <h2 className="serif text-xl font-semibold mt-6 mb-2">Advocates and parties</h2>
      <p>Profiles contain only what is already public in court records: an advocate&rsquo;s name as printed in a judgment, the side they appeared
        for, and the recorded outcome. Party names appear as they do in the published judgment titles. Portraits and one-line descriptions come
        from Wikimedia Commons and Wikidata, only for people with a public Wikipedia presence, and are shown with their licence.</p>
      <p className="mt-3">Courtcard does not collect contact details, enrolment numbers, addresses or any information beyond the court record.</p>
      <h2 className="serif text-xl font-semibold mt-6 mb-2">Your choices</h2>
      <p>Anyone can ask for a portrait to be removed, for name variants to be merged or split, or for an error to be corrected, using the{" "}
        <a className="link" href="https://github.com/Ojas-Srivastava05/courtcard/issues/new?template=correction.yml" target="_blank" rel="noopener noreferrer">correction form</a>.
        Accepted requests are applied in the next nightly build. Court records themselves cannot be removed from the public record, but a profile can
        be corrected where it misstates that record.</p>
    </article>
  );
}
