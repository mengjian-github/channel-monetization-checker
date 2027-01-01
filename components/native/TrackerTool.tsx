"use client";

import React, { useEffect, useState } from "react";
import {
  gapsFor,
  newId,
  parseNum,
  readLog,
  todayIso,
  writeLog,
  SAVED_KEY,
} from "@/lib/weekly-log";

type Raw = { subs: string; uploads: string; hours: string; shorts: string };
const EMPTY: Raw = { subs: "", uploads: "", hours: "", shorts: "" };

export function TrackerTool() {
  const [raw, setRaw] = useState<Raw>(EMPTY);
  const [note, setNote] = useState(
    "Enter this week's four figures from YouTube Studio → Earn to see the gap to each door.",
  );

  useEffect(() => {
    // nothing loaded on mount: the inputs stay empty so your own numbers are obvious
  }, []);

  const subs = parseNum(raw.subs);
  const uploads = parseNum(raw.uploads);
  const hours = parseNum(raw.hours);
  const shorts = parseNum(raw.shorts);
  const ready = subs != null && uploads != null && hours != null && shorts != null;
  const doors = gapsFor(subs, uploads, hours, shorts);

  function setField(key: keyof Raw, value: string) {
    setRaw((prev) => ({ ...prev, [key]: value }));
  }

  function addToLog() {
    if (!ready) return;
    const rows = readLog();
    const row = {
      id: newId(),
      weekEnding: todayIso(),
      subs: raw.subs,
      uploads: raw.uploads,
      hours: raw.hours,
      shorts: raw.shorts,
    };
    writeLog([...rows, row]);
    setNote("Added this week to the weekly log below.");
  }

  function handOff() {
    if (!ready) return;
    try {
      window.localStorage.setItem(
        SAVED_KEY,
        JSON.stringify({
          subs: raw.subs,
          uploads: raw.uploads,
          hours: raw.hours,
          shorts: raw.shorts,
          growth: "",
        }),
      );
    } catch {
      /* storage unavailable */
    }
  }

  return (
    <div className="ss-tool ypp-tool" id="weekly-tracker" data-state={ready ? "ready" : "idle"}>
      <div className="ypp-form" role="group" aria-label="This week's four Studio figures">
        <div className="ypp-field ss-field-control">
          <label className="ss-field-label" htmlFor="wt-subs">
            Subscribers
          </label>
          <input
            id="wt-subs"
            name="subscribers"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            placeholder="0"
            value={raw.subs}
            onChange={(e) => setField("subs", e.target.value)}
          />
          <span className="ypp-hint">Public subscriber count</span>
        </div>
        <div className="ypp-field ss-field-control">
          <label className="ss-field-label" htmlFor="wt-uploads">
            Public uploads (90 days)
          </label>
          <input
            id="wt-uploads"
            name="uploads"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            placeholder="0"
            value={raw.uploads}
            onChange={(e) => setField("uploads", e.target.value)}
          />
          <span className="ypp-hint">Videos and Shorts published</span>
        </div>
        <div className="ypp-field ss-field-control">
          <label className="ss-field-label" htmlFor="wt-hours">
            Watch hours (365 days)
          </label>
          <input
            id="wt-hours"
            name="watchHours"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            placeholder="0"
            value={raw.hours}
            onChange={(e) => setField("hours", e.target.value)}
          />
          <span className="ypp-hint">Public watch hours</span>
        </div>
        <div className="ypp-field ss-field-control">
          <label className="ss-field-label" htmlFor="wt-shorts">
            Shorts views (90 days)
          </label>
          <input
            id="wt-shorts"
            name="shortsViews"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            placeholder="0"
            value={raw.shorts}
            onChange={(e) => setField("shorts", e.target.value)}
          />
          <span className="ypp-hint">Public Shorts views</span>
        </div>
      </div>

      <div className="ypp-actions">
        <button
          type="button"
          className="ss-primary"
          onClick={addToLog}
          aria-disabled={!ready ? "true" : undefined}
          data-jtbd-action="add-week"
        >
          Add this week to the log
        </button>
        <a className="ss-secondary" href="/#check" onClick={handOff}>
          Open the checker with these numbers
        </a>
        <span className="ypp-actions-note">Then press Load saved channel on the checker.</span>
      </div>

      <p className="ypp-status" role="status" aria-live="polite">
        {note}
      </p>

      <div className="ypp-result" data-state={ready ? "ready" : "idle"} data-tool-output>
        {ready ? (
          <div className="ypp-doors">
            {doors.map((d) => (
              <div className="ypp-door" key={d.id}>
                <div className="ypp-door-head">
                  <h3>{d.title}</h3>
                  <span className="ypp-verdict" data-v={d.verdict}>
                    {d.verdict === "pass" ? "Pass" : d.verdict === "fail" ? "Fail" : "Unknown"}
                  </span>
                </div>
                <p className="ypp-gap">{d.gap}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="wt-note">
            Fill in all four numbers to score fan funding, ad revenue today and ad revenue from 1 February 2027.
          </p>
        )}
      </div>
    </div>
  );
}
