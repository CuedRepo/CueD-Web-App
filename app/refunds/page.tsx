import { LegalPage } from "@/components/LegalPage";
import { REFUNDS } from "@/lib/legal";

export const metadata = { title: "Refunds and cancellations · cueD", description: "How refunds and cancellations work for workshops booked on cueD." };

export default function Page() {
  return <LegalPage doc={REFUNDS} />;
}
