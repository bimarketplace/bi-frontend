import Link from "next/link";
import React from "react";

export interface LegalSection {
  heading: string;
  body: React.ReactNode;
}

export default function LegalPage({
  title,
  updated,
  intro,
  sections,
}: {
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
}) {
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-5 pb-24 pt-24 sm:px-6">
      <Link href="/" className="text-sm font-semibold text-[#008000]">
        Back to marketplace
      </Link>
      <h1 className="mt-4 text-3xl font-bold text-zinc-950">{title}</h1>
      <p className="mt-2 text-sm text-zinc-500">Last updated {updated}</p>
      <p className="mt-6 text-sm leading-6 text-zinc-700">{intro}</p>

      <div className="mt-8 space-y-7">
        {sections.map((section) => (
          <section key={section.heading} className="border-t border-zinc-100 pt-6">
            <h2 className="text-lg font-semibold text-zinc-950">{section.heading}</h2>
            <div className="mt-2 space-y-3 text-sm leading-6 text-zinc-700">{section.body}</div>
          </section>
        ))}
      </div>

      <p className="mt-10 text-sm text-zinc-600">
        Questions? Message us on{" "}
        <a
          href="https://wa.me/2349124848282"
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-[#008000] underline"
        >
          WhatsApp
        </a>
        .
      </p>
    </main>
  );
}
