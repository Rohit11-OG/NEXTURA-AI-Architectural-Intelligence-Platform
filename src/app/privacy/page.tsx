import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "Learn how Nextura handles data and privacy.",
};

const sections = [
  {
    title: "1. Data We Collect",
    body: "We collect account and usage information required to deliver the service, including uploaded images and generation activity.",
  },
  {
    title: "2. How Data Is Used",
    body: "Data is used to process requests, improve reliability, and operate core product features.",
  },
  {
    title: "3. Security",
    body: "We apply standard security controls for storage and transmission. Access is limited to authorized systems and operators.",
  },
  {
    title: "4. Your Rights",
    body: "You can request correction or deletion of your personal information, subject to legal and operational constraints.",
  },
  {
    title: "5. Contact",
    body: "For privacy questions, contact support through your official Nextura support channel.",
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      subtitle="Last updated: April 2026"
      sections={sections}
    />
  );
}
