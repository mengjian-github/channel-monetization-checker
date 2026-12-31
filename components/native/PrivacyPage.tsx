import React from "react";
import content from "@/content/privacy.json";
import LegalLayout, { type LegalContent } from "./LegalLayout";

export default function PrivacyPage() {
  return <LegalLayout route="/privacy/" c={content as unknown as LegalContent} variant="privacy" />;
}
