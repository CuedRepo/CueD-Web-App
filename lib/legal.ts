// Wording for /privacy, /terms, /refunds and /contact. Plain text only, so it is easy to edit and review.
// cueD is not a registered company yet (a partnership is being set up), so nothing here names a legal entity.
// When the firm is registered, add its name, address and GSTIN to CONTACT and to "Who we are" below.

import { DEFAULT_POLICY } from "./policy";
import { CONVENIENCE_FEE_PERCENT } from "./fees";

export type LegalSection = { heading: string; body: (string | string[])[] };
export type LegalDoc = { title: string; updated: string; intro: string[]; sections: LegalSection[] };

export const LEGAL_UPDATED = "18 December 2026";

export const CONTACT = {
  email: "admin@getcued.in",
  city: "Bengaluru, Karnataka, India",
  grievanceOfficer: "Nikhil Agarwal, co-founder",
  replyTime: "We reply within 2 working days.",
};

export const PRIVACY: LegalDoc = {
  title: "Privacy policy",
  updated: LEGAL_UPDATED,
  intro: [
    "cueD (getcued.in) lists dance workshops and classes in Bengaluru and lets you book them. This policy says what we collect, why, who we share it with and what you can ask us to do. It follows India's Digital Personal Data Protection Act, 2023 and the IT Act, 2000.",
  ],
  sections: [
    { heading: "Who we are", body: [
      `cueD is run from ${CONTACT.city} by its founders. For anything about your data, write to ${CONTACT.email}.`,
    ] },
    { heading: "What we collect", body: [[
      "When you book: your name, age, phone number and email, the workshop you booked and the payment status.",
      "When you sign in (optional): your name and email from Google, or the email or phone number you sign in with, and the details you add to your profile.",
      "When you sign up for workshop alerts or follow an artist: your email address, and which artists you follow.",
      "When you fill in a form without an account, such as joining a studio's regular class or asking about listing your studio or working with cueD: the name, phone number, email and details you type in. We use them only to answer you or pass your request to that studio.",
      "Studios and artists with an account: business and contact details, payout details for payments, and the workshops, classes and media they upload.",
      "How the site is used: pages visited and taps on workshops (view, play, share, book), the type of device and browser, and an anonymous id kept in your browser. We use this to count interest and improve the site; it is not linked to your name unless you are signed in. When you arrive from one of our Instagram links, we also count the visit and any Book taps against that link, without cookies or personal data.",
    ]] },
    { heading: "Why we use it", body: [[
      "To confirm your booking, send your ticket and let the studio check you in.",
      "To pass your booking details to the studio running the workshop.",
      "To send emails you asked for: booking confirmations, sign-in codes and workshop alerts.",
      "To take payments and settle money to studios, through our payment provider.",
      "To keep the site safe, prevent fraud and meet legal duties (for example tax records).",
    ]] },
    { heading: "Who we share it with", body: [
      "We do not sell your data. We share only what each party needs:",
      [
        "The studio (and, for name and count only, the artist) of the workshop you book.",
        "Service providers who run cueD for us: Supabase (database and sign-in), Vercel (hosting and page-view counts), Resend (email), PostHog (product analytics), Google (sign-in), and our payment provider (Cashfree or Razorpay). They process data only on our instructions.",
        "Authorities, when the law requires it.",
      ],
    ] },
    { heading: "Payments", body: [
      "Card, UPI and bank details are entered on the payment provider's own page. cueD never sees or stores them.",
    ] },
    { heading: "Cookies and local storage", body: [
      "We use cookies to keep you signed in, and browser storage to remember your theme and the workshops you marked interested. Analytics uses an anonymous id. We do not use advertising cookies.",
    ] },
    { heading: "Children", body: [
      "Many dancers who book are under 18. If you are under 18, a parent or guardian must make the booking or agree to it, and by booking they give consent for the details to be used as described here. We do not track children for advertising or build profiles of them.",
    ] },
    { heading: "How long we keep it", body: [
      "Booking records are kept for as long as tax and accounting law requires (usually 8 years). Alert emails are deleted when you unsubscribe. Account details are deleted when you delete your account, except records we must keep by law.",
    ] },
    { heading: "Your rights", body: [
      `You can ask to see, correct or delete your data, or withdraw consent, by writing to ${CONTACT.email}. Signed-in dancers can also delete their account from their profile. Every alert email has a one-tap unsubscribe link.`,
    ] },
    { heading: "Security", body: [
      "Data is stored with access controls so each studio sees only its own bookings. No system is perfect; if a breach affects you, we will tell you and the authorities as the law requires.",
    ] },
    { heading: "Grievance officer", body: [
      `${CONTACT.grievanceOfficer}. Email ${CONTACT.email}. ${CONTACT.replyTime} You can also complain to the Data Protection Board of India.`,
    ] },
    { heading: "Changes", body: [
      "If we change this policy we will update the date above, and tell signed-in users by email for big changes.",
    ] },
  ],
};

export const TERMS: LegalDoc = {
  title: "Terms of use",
  updated: LEGAL_UPDATED,
  intro: [
    "These terms apply when you use getcued.in or book through it. By using the site or booking, you agree to them.",
  ],
  sections: [
    { heading: "What cueD is", body: [
      "cueD is a listing and booking platform. Workshops and classes are run by the studios and artists listed, not by cueD. The studio is responsible for the class itself: the venue, the artist, the timing, safety and its refund policy.",
    ] },
    { heading: "Listings", body: [
      "Studios and artists add their own workshops. Some listings marked Unclaimed are collected from studios' public pages and link out to the studio's own site; for those, you book and pay on the studio's site under its terms, not cueD's. We try to keep listings correct but cannot promise that every detail is accurate or that a workshop will happen.",
    ] },
    { heading: "Booking and payment", body: [[
      "You must give correct details (name, age, phone, email). Your spot is confirmed only when you see the confirmation and get the email.",
      `Prices are in Indian rupees. A convenience fee of about ${CONVENIENCE_FEE_PERCENT}% is added at checkout to cover payment charges; it is shown before you pay.`,
      "Payments are handled by our payment provider. The studio receives the workshop price less cueD's commission.",
      "Some studios may ask you to pay them directly; then the studio's own payment terms apply.",
      "If you are under 18, a parent or guardian must book for you or agree to the booking.",
    ]] },
    { heading: "Cancellations and refunds", body: [
      "Each studio sets its refund policy, and it is shown before you book. See our refunds page for how refunds work and what happens if a studio cancels.",
    ] },
    { heading: "Taking part", body: [
      "Dance is physical. You take part at your own risk and should follow the studio's and artist's instructions. Studios may refuse entry for unsafe or disruptive behaviour. Studio house rules apply at the venue.",
    ] },
    { heading: "Accounts", body: [
      "Studio, artist and dancer accounts are personal. Keep your sign-in safe and tell us if you think someone else used it. We may suspend accounts that break these terms, list fake workshops or misuse other people's data.",
    ] },
    { heading: "Content", body: [
      "Studios and artists keep the rights to the posters, videos and text they upload, and give cueD permission to show them on the site and in cueD's own promotion of those workshops. Do not upload anything you do not have the right to share. To report content, write to us and we will take it down if it breaks these terms or the law.",
    ] },
    { heading: "What you may not do", body: [[
      "Use the site for anything unlawful, or to send spam.",
      "Copy or scrape the site in bulk, or try to break or overload it.",
      "Book with someone else's details without their permission.",
    ]] },
    { heading: "Liability", body: [
      "cueD is not responsible for how a workshop is run, injuries at the venue, or losses caused by a studio or artist. As far as the law allows, our total liability for any booking is limited to the amount you paid cueD for it. Nothing here takes away your rights under the Consumer Protection Act, 2019.",
    ] },
    { heading: "Law and disputes", body: [
      "These terms are governed by the laws of India. Courts in Bengaluru have jurisdiction. Please write to us first; most problems can be fixed quickly.",
    ] },
    { heading: "Changes", body: [
      "We may update these terms. The date above shows the latest version; bookings follow the terms in place when they were made.",
    ] },
  ],
};

export const REFUNDS: LegalDoc = {
  title: "Refunds and cancellations",
  updated: LEGAL_UPDATED,
  intro: [
    "Every studio on cueD sets its own refund policy. You see it, and agree to it, in the booking form before you pay.",
  ],
  sections: [
    { heading: "If you cancel", body: [
      "The studio's policy decides whether you get money back. Common policies on cueD are: no refunds once booked; or a full refund of the workshop price if you cancel at least 24 or 48 hours before.",
      `If a studio has not set a policy, this applies: ${DEFAULT_POLICY}`,
      `To cancel, write to ${CONTACT.email} with your ticket code, or contact the studio.`,
    ] },
    { heading: "If the studio cancels or moves the workshop", body: [
      "If a workshop is cancelled by the studio, you get a full refund of what you paid, including the convenience fee. If it is moved to a new date or time and you cannot make it, you can ask for a full refund.",
    ] },
    { heading: "Convenience fee", body: [
      "The convenience fee covers payment charges. It is not refunded when you cancel, but it is refunded when the studio cancels.",
    ] },
    { heading: "How and when", body: [
      "Approved refunds go back to the same card, UPI or bank account you paid from, usually within 5 to 7 working days. Your bank may take longer to show it.",
    ] },
    { heading: "Listings booked on a studio's own site", body: [
      "For Unclaimed listings you book and pay on the studio's own site, so refunds are handled by that studio.",
    ] },
  ],
};

export const CONTACT_DOC: LegalDoc = {
  title: "Contact us",
  updated: LEGAL_UPDATED,
  intro: [
    `Questions about a booking, a refund, your data, or listing your studio: write to ${CONTACT.email}. ${CONTACT.replyTime}`,
  ],
  sections: [
    { heading: "Bookings and refunds", body: [
      "Include your ticket code and the email you booked with. For questions about the class itself (venue, timing, what to bring) the studio is often fastest; its details are on its page.",
    ] },
    { heading: "Studios and artists", body: [
      "Want to list your workshops or claim an Unclaimed listing? Email us and we will set you up.",
    ] },
    { heading: "Grievance officer", body: [
      `${CONTACT.grievanceOfficer}, ${CONTACT.email}.`,
    ] },
    { heading: "Where we are", body: [CONTACT.city] },
  ],
};
