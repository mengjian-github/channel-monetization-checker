import React from "react";
import content from "@/content/terms.json";
import LegalLayout, { type LegalContent } from "./LegalLayout";

export default function TermsPage() {
  return <LegalLayout route="/terms/" c={content as unknown as LegalContent} variant="terms" />;
}
