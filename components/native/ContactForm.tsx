"use client";

import React, { useState } from "react";

type Strings = {
  contactEmailLabel: string;
  contactEmailPlaceholder: string;
  contactMessageLabel: string;
  contactMessagePlaceholder: string;
  contactSubmit: string;
  contactSending: string;
  contactSuccess: string;
  contactError: string;
  contactNeedBoth: string;
};

export default function ContactForm({ strings }: { strings: Strings }) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (!email.trim() || !message.trim()) {
      setStatus(strings.contactNeedBoth);
      return;
    }
    setBusy(true);
    setStatus(strings.contactSending);
    try {
      const res = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email.trim(), message: message.trim(), page: "/contact/" }),
      });
      if (!res.ok) throw new Error("failed");
      const data = await res.json().catch(() => ({}));
      if (data && data.stored === false) throw new Error("failed");
      setStatus(strings.contactSuccess);
      setMessage("");
    } catch {
      setStatus(strings.contactError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="pg-contact-form" data-shipsite-contact onSubmit={submit}>
      <label className="pg-field">
        <span>{strings.contactEmailLabel}</span>
        <input
          type="email"
          name="email"
          autoComplete="email"
          required
          value={email}
          placeholder={strings.contactEmailPlaceholder}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <label className="pg-field">
        <span>{strings.contactMessageLabel}</span>
        <textarea
          name="message"
          rows={6}
          required
          value={message}
          placeholder={strings.contactMessagePlaceholder}
          onChange={(e) => setMessage(e.target.value)}
        />
      </label>
      <button className="pg-btn pg-btn-primary" type="submit" aria-busy={busy} disabled={busy}>
        {busy ? strings.contactSending : strings.contactSubmit}
      </button>
      <p className="pg-form-status" data-shipsite-status role="status" aria-live="polite">
        {status}
      </p>
    </form>
  );
}
