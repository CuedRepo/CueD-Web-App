import { LegalPage } from "@/components/LegalPage";
import { CONTACT_DOC } from "@/lib/legal";

export const metadata = { title: "Contact us · cueD", description: "How to reach cueD about bookings, refunds, your data or listing your studio." };

export default function Page() {
  return <LegalPage doc={CONTACT_DOC} />;
}
