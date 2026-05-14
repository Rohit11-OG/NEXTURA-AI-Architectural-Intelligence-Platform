import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "Read the terms and conditions for using Nextura.",
};

const sections = [
  {
    title: "1. Acceptance of Terms",
    body: "By using Nextura, you agree to these terms. If you do not agree, please do not use the service.",
  },
  {
    title: "2. Service Scope",
    body: "Nextura provides AI-assisted image generation tools. Features may change as the product evolves.",
  },
  {
    title: "3. Uploaded Content",
    body: "You are responsible for ensuring you have rights to upload and process any image or design input.",
  },
  {
    title: "4. Generated Output",
    body: "You retain ownership of your generated output, subject to applicable law and these terms.",
  },
  {
    title: "5. Liability",
    body: "The service is provided as-is. Always validate generated outputs before production use.",
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms & Conditions"
      subtitle="Last updated: April 2026"
      sections={sections}
    />
  );
}
