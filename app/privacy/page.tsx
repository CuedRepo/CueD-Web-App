import { LegalPage } from "@/components/LegalPage";
import { PRIVACY } from "@/lib/legal";

export const metadata = { title: "Privacy policy · cueD", description: "What cueD collects, why, who it is shared with and your rights." };

export default function Page() {
  return <LegalPage doc={PRIVACY} />;
}
