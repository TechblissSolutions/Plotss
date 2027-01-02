'use client';
import { useApp } from '../AppProvider';
import { ArrowUpRight } from 'lucide-react';
import React from 'react';
import Link from 'next/link';
import { T, useContent } from '../content';

/** Text the admin can edit under Admin → Content. Keep defaults free of apostrophes, quotes and ampersands. */

const Shell = ({ eyebrow, title, intro, children }: { eyebrow: React.ReactNode; title: React.ReactNode; intro?: React.ReactNode; children: React.ReactNode }) => (
  <main>
    <section className="border-b border-line bg-ivory">
      <div className="container-site max-w-5xl py-7 md:py-10">
        <nav aria-label="Breadcrumb" className="mb-4 text-xs text-stone">
          <Link href="/" className="hover:text-clay">Home</Link> <span aria-hidden>/</span> <span className="text-graphite">{eyebrow}</span>
        </nav>
        <h1 className="font-serif-headline text-4xl font-bold md:text-5xl">{title}</h1>
        {intro && <p className="mt-4 max-w-2xl text-lg text-stone">{intro}</p>}
      </div>
    </section>
    <div className="container-site max-w-5xl py-8">{children}</div>
  </main>
);

const CTA = () => (
  <div className="mt-12 flex flex-wrap gap-3">
    <a href="/search" className="market-primary"><T k="page.cta.browse">Browse listings</T></a>
    <a href="/post-listing" className="market-secondary"><T k="page.cta.post">Post a listing</T></a>
  </div>
);

export function AboutPage() {
  const values: [string, string, string, string][] = [
    ['about.v1.t', 'Comparable property facts', 'about.v1.d', 'Compare reported usable area, truck access and asking terms. Ask the lister for any details that are missing.'],
    ['about.v2.t', 'Enquiries with consent', 'about.v2.d', 'Review your message and the contact details you choose to share before sending an enquiry to the listing contact.'],
    ['about.v3.t', 'Evidence with a scope', 'about.v3.d', 'Where review information is available, the listing identifies the reviewed fact and date. Check commercial terms and site conditions before committing.'],
  ];
  return (
    <Shell eyebrow={<T k="about.crumb">About us</T>} title={<T k="about.title">About Plotss</T>} intro={<T k="about.intro">Plotss is an industrial property marketplace for warehouses and industrial plots across Delhi NCR.</T>}>
      <div className="max-w-3xl">
        <div className="space-y-4 text-graphite">
          <h2 className="font-serif-headline text-2xl font-bold"><T k="about.story.h">Why we built it</T></h2>
          <p><T k="about.story.p1">A site visit is more useful when you already know the usable space, approach road and basis for the asking price.</T></p>
          <p><T k="about.story.p2">Plotss brings these facts into the listing and comparison so you can decide what to ask before you travel.</T></p>
          <p><Link href="/report" className="market-link"><T k="about.report">Report incorrect listing information</T></Link></p>
        </div>
      </div>
      <h2 className="font-serif-headline mt-14 text-2xl font-bold"><T k="about.values.h">What we stand for</T></h2>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {values.map(([tk, t, dk, d]) => (
          <div key={tk} className="rounded-md border border-line bg-white p-6">
            <h3 className="font-serif-headline text-lg font-bold"><T k={tk}>{t}</T></h3>
            <p className="mt-2 text-sm text-stone"><T k={dk}>{d}</T></p>
          </div>
        ))}
      </div>
      <CTA />
    </Shell>
  );
}

export function ContactPage() {
  const { visualReview } = useApp();
  const { texts } = useContent();
  const email = texts['contact.email']?.trim() ?? '';
  const phone = texts['contact.phone']?.replace(/[^+\d]/g, '') ?? '';
  const whatsApp = texts['contact.whatsapp']?.replace(/\D/g, '') ?? '';
  const contactChannels = [
    { label: 'Email', text: email, href: /^[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/.test(email) ? `mailto:${email}` : null },
    { label: 'Phone', text: phone, href: /^\+[1-9]\d{7,14}$/.test(phone) && phone !== '+919000000000' ? `tel:${phone}` : null },
    { label: 'WhatsApp', text: whatsApp, href: /^[1-9]\d{7,14}$/.test(whatsApp) && whatsApp !== '919000000000' ? `https://wa.me/${whatsApp}` : null },
  ];
  return (
    <Shell eyebrow={<T k="contact.crumb">Contact</T>} title={<T k="contact.title">Contact Plotss</T>} intro={<T k="contact.intro">Send a property enquiry or report a problem with a listing.</T>}>
      {contactChannels.some(channel => channel.href) && <div className="grid gap-5 md:grid-cols-3">{contactChannels.map(channel => channel.href && (
        <section key={channel.label} className="rounded-md border border-line bg-white p-6">
          <h2 className="text-sm font-semibold">{channel.label}</h2>
          <a href={channel.href} className="mt-2 block break-words font-semibold text-clay hover:underline">{channel.text}</a>
        </section>
      ))}</div>}
      {visualReview ? <nav className="enquiry-desk" aria-label="Choose a topic">
        {[
          ['/search','Property enquiries','Find a listing and try the guided questions.'],
          ['/review/owner','List a property','Explore the owner workspace and listing review process.'],
          ['/review/studio','Plotss Studio','See how property films and project reviews work.'],
          ['/review/admin','Listing concerns','Preview how the team reviews a reported issue.']
        ].map(([url,name,description],i) => <Link key={url} href={url}>
          <small>0{i+1}</small><span><strong>{name}</strong>{description}</span><ArrowUpRight aria-hidden />
        </Link>)}
      </nav> : <>
      <p className="mt-6 text-sm text-stone"><T k="contact.listing.note">For questions about a property, open its listing and send an enquiry to the listing contact.</T></p>
      <Link href="/report" className="market-link mt-4 inline-block"><T k="contact.report">Report a listing or raise a complaint</T></Link>
      <CTA /></>}
    </Shell>
  );
}

const FAQ: [string, string, string, string][] = [
  ['faq.q1', 'What is included in monthly warehouse rent?', 'faq.a1', 'Check the asking rent, billing area and billing period. Confirm maintenance, taxes, utilities, deposits and other costs with the lister if the offer leaves them open.'],
  ['faq.q2', 'How is usable area different from billed area?', 'faq.a2', 'Usable area is the space you can operate in. Billed area is the area used to calculate rent. Compare both figures and confirm which spaces the billed area includes.'],
  ['faq.q3', 'When was availability confirmed?', 'faq.a3', 'Check the last confirmation on the listing. If the date is missing or stale, ask the lister to confirm availability before you travel.'],
  ['faq.q4', 'Can my truck reach the gate?', 'faq.a4', 'Compare the reported approach road and gate clearance with your vehicle. Ask about turning space, loading access and restrictions if these facts are missing.'],
  ['faq.q5', 'Which areas does Plotss cover?', 'faq.a5', 'Plotss focuses on warehouses and industrial plots in Delhi NCR. Search shows the locations and transaction types with published offers.'],
  ['faq.q6', 'What has been reviewed on a listing?', 'faq.a6', 'An evidence entry identifies the specific reviewed fact and date when available. Confirm commercial terms, title and permits before deciding.'],
  ['faq.q7', 'Where can I manage my listing?', 'faq.a7', 'Open your seller dashboard to view your drafts and check listing status. Use the listing report link if a published fact needs correction.'],
  ['faq.q8', 'What happens when I send an enquiry?', 'faq.a8', 'Review the recipient, message and contact-sharing choice before sending. Find the enquiry and any visit updates in your buyer dashboard.'],
];

export function FaqPage() {
  return (
    <Shell eyebrow={<T k="faq.crumb">FAQ</T>} title={<T k="faq.title">Frequently asked questions</T>} intro={<T k="faq.intro">Quick answers about buying, selling and how PLOTSS works.</T>}>
      <div className="divide-y divide-line rounded-md border border-line bg-white">
        {FAQ.map(([qk, q, ak, a]) => (
          <details key={qk} className="group p-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
              <T k={qk}>{q}</T>
              <span aria-hidden className="text-clay transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="mt-3 text-sm text-stone"><T k={ak}>{a}</T></p>
          </details>
        ))}
      </div>
      <p className="mt-6 text-sm text-stone"><T k="faq.more">Still have a question?</T> <a href="/contact" className="font-semibold text-clay hover:underline"><T k="faq.more.link">Contact us</T></a></p>
    </Shell>
  );
}

type Section = [string, string, string, string];
const LEGAL: Record<'terms' | 'privacy' | 'rera', { head: [string, string, string, string, string, string]; sections: Section[] }> = {
  terms: {
    head: ['terms.crumb', 'Terms of Service', 'terms.title', 'Terms of Service', 'terms.intro', 'Please read these terms before using PLOTSS. By using the site you agree to them.'],
    sections: [
      ['terms.s1.h', 'What PLOTSS is', 'terms.s1.p', 'PLOTSS is an online marketplace where owners list land and buyers find it. We are not a party to any sale and we do not act as a broker or lawyer unless we say so in writing.'],
      ['terms.s2.h', 'Your account', 'terms.s2.p', 'Give true details and keep your login safe. You are responsible for what happens under your account.'],
      ['terms.s3.h', 'Listings', 'terms.s3.p', 'Sellers must own the land or have written permission to list it, and must give accurate details. We may reject, edit or remove any listing that looks wrong or unsafe.'],
      ['terms.s4.h', 'Buying safely', 'terms.s4.p', 'Listing information is given by sellers. Always visit the site, check title papers and take legal advice before you pay any money.'],
      ['terms.s5.h', 'Not allowed', 'terms.s5.p', 'Do not post false listings, copy contact details in bulk, harass other users or try to break the site.'],
      ['terms.s6.h', 'Liability', 'terms.s6.p', 'PLOTSS gives information as it is provided to us and is not responsible for deals between users, to the extent the law allows.'],
      ['terms.s7.h', 'Changes', 'terms.s7.p', 'We may update these terms from time to time. Continued use means you accept the new terms.'],
    ],
  },
  privacy: {
    head: ['privacy.crumb', 'Privacy Policy', 'privacy.title', 'Privacy Policy', 'privacy.intro', 'This page explains what we collect, why, and the choices you have.'],
    sections: [
      ['privacy.s1.h', 'What we collect', 'privacy.s1.p', 'Your name, email or phone number when you sign in, the listings you post, and your messages to owners. With your consent we also record which pages and buttons are used so we can improve the site.'],
      ['privacy.s2.h', 'How we use it', 'privacy.s2.p', 'To run your account, show listings, connect buyers with owners, prevent misuse and improve the service.'],
      ['privacy.s3.h', 'Who sees your details', 'privacy.s3.p', 'Owner phone numbers are shown only to signed-in buyers, with daily limits. We do not sell your personal data.'],
      ['privacy.s4.h', 'Analytics and cookies', 'privacy.s4.p', 'We use our own privacy-friendly analytics only after you accept the banner. We never record what you type. You can decline and the site still works.'],
      ['privacy.s5.h', 'How long we keep data', 'privacy.s5.p', 'Analytics events are deleted after 13 months. Account and listing data is kept while your account is active.'],
      ['privacy.s6.h', 'Your choices', 'privacy.s6.p', 'You can ask us to see, correct or delete your data by writing to us from the Contact page.'],
    ],
  },
  rera: {
    head: ['rera.crumb', 'RERA Disclaimer', 'rera.title', 'RERA Disclaimer', 'rera.intro', 'Please read this before relying on any listing.'],
    sections: [
      ['rera.s1.h', 'Information only', 'rera.s1.p', 'Listings are posted by owners and are shown for information. PLOTSS does not confirm that a listing is registered under RERA or any other law unless it clearly says so.'],
      ['rera.s2.h', 'Do your own checks', 'rera.s2.p', 'Before buying, check the registration, title, land use, dues and approvals with the relevant authority and a qualified lawyer.'],
      ['rera.s3.h', 'AI screening', 'rera.s3.p', 'The AI-screened label means an automatic check found no obvious warning signs. It is not a legal verification.'],
    ],
  },
};

export function LegalPage({ doc }: { doc: 'terms' | 'privacy' | 'rera' }) {
  const d = LEGAL[doc];
  const { visualReview } = useApp();
  return (
    <Shell eyebrow={<T k={d.head[0]}>{d.head[1]}</T>} title={<T k={d.head[2]}>{d.head[3]}</T>} intro={<T k={d.head[4]}>{d.head[5]}</T>}>
      {visualReview && <nav aria-label="On this page" className="reading-index"><strong>On this page</strong>
        {d.sections.map(([hk,h]) => <a key={hk} href={`#${hk}`}><T k={hk}>{h}</T></a>)}
      </nav>}
      <div className="max-w-3xl space-y-8">
        {d.sections.map(([hk, h, pk, p]) => (
          <section key={hk} id={hk}>
            <h2 className="font-serif-headline text-xl font-bold"><T k={hk}>{h}</T></h2>
            <p className="mt-2 text-graphite"><T k={pk}>{p}</T></p>
          </section>
        ))}
      </div>
    </Shell>
  );
}
