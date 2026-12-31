"use client";

import React, { useState } from "react";

export type Plan = {
  id: string;
  name: string;
  monthly: string;
  annualMonthly: string;
  annualTotal: string;
  save: string;
  introPrice?: string;
  introNote?: string;
  features: string[];
  recommended?: boolean;
};

const PLANS: Plan[] = [
  {
    id: "free",
    name: "Free",
    monthly: "$0",
    annualMonthly: "$0",
    annualTotal: "$0",
    save: "",
    features: [
      "Unlimited checks of both Partner Program thresholds",
      "Today's rules and the February 1, 2027 rules side by side",
      "Gap and projected date from your own growth rate",
      "No sign-in",
    ],
  },
  {
    id: "tracker",
    name: "Tracker",
    monthly: "$4.99",
    annualMonthly: "$3.25",
    annualTotal: "$39",
    save: "Save $20.88 a year",
    introPrice: "$1.99",
    introNote: "First month $1.99 for new customers, then $4.99/mo — cancel anytime",
    features: [
      "10 saved channels checked every day",
      "365 days of history per saved channel",
      "10 email alerts a month when a channel nears a threshold",
      "Unlimited checks of every channel you watch",
    ],
    recommended: true,
  },
  {
    id: "pro",
    name: "Pro",
    monthly: "$12.99",
    annualMonthly: "$10.75",
    annualTotal: "$129",
    save: "Save $26.88 a year",
    features: [
      "50 saved channels checked every day",
      "1,095 days of history per saved channel",
      "100 email alerts a month when a channel nears a threshold",
      "Built for a roster of channels",
    ],
  },
];

function CheckoutButton({
  planId,
  label,
  primary,
}: {
  planId: string;
  label: string;
  primary?: boolean;
}) {
  if (planId === "free") {
    return (
      <a className={primary ? "pg-btn pg-btn-primary" : "pg-btn"} href="/">
        {label}
      </a>
    );
  }
  return (
    <a
      className={primary ? "pg-btn pg-btn-primary" : "pg-btn"}
      href={`/api/pay/checkout?plan=${planId}`}
      data-shipsite-checkout
      data-product={planId}
      data-shipsite-cta
      data-shipsite-moment="page"
      data-shipsite-offer={planId}
    >
      {label}
    </a>
  );
}

export default function PricingPlans() {
  const [billing, setBilling] = useState<"monthly" | "annual">("monthly");

  return (
    <div className="pricing-plans">
      <div className="pricing-toggle" role="group" aria-label="Billing period">
        <button
          type="button"
          className="pricing-toggle-btn"
          data-active={billing === "monthly" ? "true" : "false"}
          aria-pressed={billing === "monthly"}
          onClick={() => setBilling("monthly")}
        >
          Monthly
        </button>
        <button
          type="button"
          className="pricing-toggle-btn"
          data-active={billing === "annual" ? "true" : "false"}
          aria-pressed={billing === "annual"}
          onClick={() => setBilling("annual")}
        >
          Yearly
        </button>
      </div>

      <div className="pricing-grid" data-billing="monthly" hidden={billing !== "monthly"}>
        {PLANS.map((p) => (
          <article
            key={p.id}
            className="pricing-card"
            data-recommended={p.recommended ? "true" : undefined}
          >
            <div className="pricing-card-head">
              <h3>{p.name}</h3>
              {p.recommended ? <span className="pricing-badge">Recommended</span> : null}
            </div>
            {p.id === "tracker" ? (
              <p className="pricing-price">
                <span className="pricing-price-now">{p.introPrice}</span>
                <span className="pricing-price-unit">first month</span>
              </p>
            ) : (
              <p className="pricing-price">
                <span className="pricing-price-now">{p.monthly}</span>
                <span className="pricing-price-unit">/ month</span>
              </p>
            )}
            {p.id === "tracker" ? (
              <p className="pricing-terms">{p.introNote}</p>
            ) : (
              <p className="pricing-terms">
                {p.id === "pro" ? "Billed monthly · cancel anytime" : "No account needed"}
              </p>
            )}
            <ul className="pricing-features">
              {p.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <CheckoutButton
              planId={p.id}
              label={
                p.id === "free"
                  ? "Open the free checker"
                  : p.id === "tracker"
                    ? "Start Tracker — $1.99 first month"
                    : "Start Pro — $12.99/mo"
              }
              primary={p.id === "tracker"}
            />
          </article>
        ))}
      </div>

      <div className="pricing-grid" data-billing="annual" hidden={billing !== "annual"}>
        {PLANS.map((p) => (
          <article
            key={p.id}
            className="pricing-card"
            data-recommended={p.recommended ? "true" : undefined}
          >
            <div className="pricing-card-head">
              <h3>{p.name}</h3>
              {p.recommended ? <span className="pricing-badge">Recommended</span> : null}
            </div>
            <p className="pricing-price">
              <span className="pricing-price-now">
                {p.id === "free" ? "$0" : p.annualMonthly}
              </span>
              <span className="pricing-price-unit">/ month</span>
            </p>
            <p className="pricing-terms">
              {p.id === "free"
                ? "No account needed"
                : `Billed ${p.annualTotal} a year · ${p.save}`}
            </p>
            <ul className="pricing-features">
              {p.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <CheckoutButton
              planId={p.id === "free" ? "free" : `${p.id}-annual`}
              label={
                p.id === "free"
                  ? "Open the free checker"
                  : p.id === "tracker"
                    ? "Start Tracker — $39 a year"
                    : "Start Pro — $129 a year"
              }
              primary={p.id === "tracker"}
            />
          </article>
        ))}
      </div>
    </div>
  );
}
