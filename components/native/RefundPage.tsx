import React from "react";
import content from "@/content/refund.json";
import LegalLayout, { type LegalContent } from "./LegalLayout";

export default function RefundPage() {
  return <LegalLayout route="/refund/" c={content as unknown as LegalContent} variant="refund" />;
}
