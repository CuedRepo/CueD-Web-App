import Link from "next/link";
import { findByToken } from "@/lib/alerts-server";
import { maskEmail } from "@/lib/alerts";
import { ConfirmButton } from "./ConfirmButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Confirm alerts · cueD", robots: { index: false } };

/**
 * /alerts/confirm?t=<token>, from the link in the first alert or follow email. A tap on the button confirms the email,
 * and only confirmed emails get digest, follow and "almost full" emails. It isn't done on page load, because some mail
 * scanners open every link in an email, which would confirm addresses nobody asked to sign up.
 */
export default async function Confirm({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const t = (await searchParams).t ?? "";
  const sub = await findByToken(t);
  return (
    <main className="wrap" style={{ paddingTop: 70, paddingBottom: 60 }}>
      <div className="narrow">
        <h1>Workshop alerts</h1>
        {!sub ? (
          <p>This link doesn&apos;t match any alert sign-up. It may be old or cut short. <Link href="/">Back to workshops</Link></p>
        ) : (
          <ConfirmButton token={t} email={maskEmail(sub.email)} />
        )}
      </div>
    </main>
  );
}
