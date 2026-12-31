"use client";

import React, { useEffect, useState } from "react";

type PaidId = "tracker" | "pro";

type PaidPlan = {
  id: PaidId;
  name: string;
  monthly: string;
  annualMonthly: string;
  annualTotal: string;
  annualSave: string;
  introPrice?: string;
  monthlyTerms: string;
  annualTerms: string;
  features: string[];
  recommended?: boolean;
};

const FREE_FEATURES = [
  "Unlimited checks of both Partner Program thresholds",
  "Today's rules and the February 1, 2027 rules side by side",
  "Gap and projected date from your own growth rate",
  "No sign-in",
];

const PAID_PLANS: PaidPlan[] = [
  {
    id: "tracker",
    name: "Tracker",
    monthly: "$4.99",
    annualMonthly: "$3.25",
    annualTotal: "$39",
    annualSave: "save 35%",
    introPrice: "$1.99",
    monthlyTerms: "Then $4.99/mo · cancel anytime",
    annualTerms: "Billed $39 a year · save 35%",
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
    annualSave: "save 17%",
    monthlyTerms: "Billed monthly · cancel anytime",
    annualTerms: "Billed $129 a year · save 17%",
    features: [
      "50 saved channels checked every day",
      "1,095 days of history per saved channel",
      "100 email alerts a month when a channel nears a threshold",
      "Side-by-side dashboard for every saved channel",
      "CSV export of your saved channels",
    ],
  },
];

function CheckoutButton({
  planId,
  label,
  primary,
  ready,
}: {
  planId: string;
  label: string;
  primary?: boolean;
  ready: boolean;
}) {
  if (planId === "free") {
    return (
      <a className={primary ? "pg-btn pg-btn-primary" : "pg-btn"} href="/">
        {label}
      </a>
    );
  }
  if (!ready) {
    return (
      <button type="button" className="pg-btn pg-btn-pending" disabled>
        Checkout not connected yet
      </button>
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

function PaidCard({ p, billing, ready }: { p: PaidPlan; billing: "monthly" | "annual"; ready: boolean }) {
  const annual = billing === "annual";
  const annualPlanId = `${p.id}-annual`;
  const showIntro = !annual && Boolean(p.introPrice);
  return (
    <article className="pricing-card" data-recommended={p.recommended ? "true" : undefined}>
      <div className="pricing-card-head">
        <h3>{p.name}</h3>
        {p.recommended ? <span className="pricing-badge">Recommended</span> : null}
      </div>
      {showIntro ? (
        <p className="pricing-price">
          <span className="pricing-price-now">{p.introPrice}</span>
          <span className="pricing-price-was">{p.monthly}</span>
          <span className="pricing-price-unit">first month</span>
        </p>
      ) : (
        <p className="pricing-price">
          <span className="pricing-price-now">{annual ? p.annualMonthly : p.monthly}</span>
          <span className="pricing-price-unit">/ month</span>
        </p>
      )}
      <p className="pricing-terms">{annual ? p.annualTerms : p.monthlyTerms}</p>
      <ul className="pricing-features">
        {p.features.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <CheckoutButton
        planId={annual ? annualPlanId : p.id}
        label={
          annual
            ? `Start ${p.name} — ${p.annualTotal} a year`
            : showIntro
              ? `Start ${p.name} — ${p.introPrice} first month`
              : `Start ${p.name} — ${p.monthly}/mo`
        }
        primary={Boolean(p.recommended)}
        ready={ready}
      />
    </article>
  );
}

export default function PricingPlans() {
  const [billing, setBilling] = useState<"monthly" | "annual">("monthly");
  const [ready, setReady] = useState(true);

  useEffect(() => {
    let alive = true;
    fetch("/api/pay/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d) return;
        if (d.ready !== true) setReady(false);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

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

      <div className="pricing-grid">
        <article className="pricing-card">
          <div className="pricing-card-head">
            <h3>Free</h3>
          </div>
          <p className="pricing-price">
            <span className="pricing-price-now">$0</span>
            <span className="pricing-price-unit">/ month</span>
          </p>
          <p className="pricing-terms">No account needed</p>
          <ul className="pricing-features">
            {FREE_FEATURES.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
          <CheckoutButton planId="free" label="Open the free checker" ready={ready} />
        </article>

        <div className="pricing-paid" data-billing="monthly" hidden={billing !== "monthly"}>
          {PAID_PLANS.map((p) => (
            <PaidCard key={`${p.id}-monthly`} p={p} billing="monthly" ready={ready} />
          ))}
        </div>

        <div className="pricing-paid" data-billing="annual" hidden={billing !== "annual"}>
          {PAID_PLANS.map((p) => (
            <PaidCard key={`${p.id}-annual`} p={p} billing="annual" ready={ready} />
          ))}
        </div>
      </div>
    </div>
  );
}
