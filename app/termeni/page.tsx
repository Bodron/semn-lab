import { siteOperator } from "../analytics/config.server";
import { LegalDocument } from "../analytics/legal-documents";

export default function TermsPage() {
  return <LegalDocument kind="terms" operator={siteOperator()} />;
}
