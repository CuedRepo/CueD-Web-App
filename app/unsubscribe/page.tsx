import Link from "next/link";
import { findByToken } from "@/lib/alerts-server";
import { maskEmail } from "@/lib/alerts";
import { UnsubscribeButton } from "./UnsubscribeButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Unsubscribe · cueD", robots: { index: false } };

/**
 * /unsubscribe?t=<token>, from the link in every alert email. One tap on the button turns alerts off. (It isn't done
 * on page load, because some mail scanners open every link in an email.)
 */
export default async function Unsubscribe({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const t = (await searchParams).t ?? "";
  const sub = await findByToken(t);
  return (
    <main className="wrap" style={{ paddingTop: 70, paddingBottom: 60 }}>
      <div className="narrow">
        <h1>Workshop alerts</h1>
        {!sub ? (
          <p>This link doesn&apos;t match any alert sign-up. It may be old or cut short. <Link href="/">Back to workshops</Link></p>
        ) : sub.unsubscribed_at ? (
          <p>You&apos;re already unsubscribed, so <b>{maskEmail(sub.email)}</b> won&apos;t get any more alerts. <Link href="/">Back to workshops</Link></p>
        ) : (
          <UnsubscribeButton token={t} email={maskEmail(sub.email)} />
        )}
      </div>
    </main>
  );
}
