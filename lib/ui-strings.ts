/**
 * Every word the site's own code writes for a visitor lives here by key.
 * Pages pass uiStringsFor(language) to client tools as props.
 */
export const primary = {
  skipToContent: "Skip to content",
  backToTool: "Check a channel now",
  contactEmailLabel: "Your email",
  contactEmailPlaceholder: "you@example.com",
  contactMessageLabel: "Your message",
  contactMessagePlaceholder: "What happened, on which page, and what you expected to see.",
  contactSubmit: "Send message",
  contactSending: "Sending…",
  contactSuccess: "Stored. Your message was received and will be read — replies go to the email you gave.",
  contactError: "Your message could not be stored. Please try again in a moment.",
  contactNeedBoth: "Add both an email address and a message before sending.",
  menuOpen: "Open menu",
  menuClose: "Close menu",
  siteNavLabel: "Site",
  siteMenuLabel: "Site menu",
} as const;

export type UiStrings = Record<keyof typeof primary, string>;

export function uiStringsFor(_language?: string): UiStrings {
  return { ...primary };
}

export default primary;
