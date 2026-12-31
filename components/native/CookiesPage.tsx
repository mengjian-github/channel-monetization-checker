import React from "react";
import content from "@/content/cookies.json";
import LegalLayout, { type LegalContent } from "./LegalLayout";

export default function CookiesPage() {
  return <LegalLayout route="/cookies/" c={content as unknown as LegalContent} variant="cookies" />;
}
