import { LegalPage } from "@/components/LegalPage";
import { TERMS } from "@/lib/legal";

export const metadata = { title: "Terms of use · cueD", description: "The terms for using getcued.in and booking dance workshops through it." };

export default function Page() {
  return <LegalPage doc={TERMS} />;
}
