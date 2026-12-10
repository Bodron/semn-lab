import { siteOperator } from "../analytics/config.server";
import { LegalDocument } from "../analytics/legal-documents";

export default function PrivacyPage() {
  return <LegalDocument kind="privacy" operator={siteOperator()} />;
}
