"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  copyText,
  EXAMPLE_ROWS,
  gapsForRow,
  LOG_EVENT,
  LOG_HEADER,
  logToTsv,
  readLog,
  writeLog,
  type WeekRow,
} from "@/lib/weekly-log";

const COLS: { key: keyof Pick<WeekRow, "weekEnding" | "subs" | "uploads" | "hours" | "shorts">; label: string; type: string }[] = [
  { key: "weekEnding", label: "Week ending", type: "date" },
  { key: "subs", label: "Subscribers", type: "number" },
  { key: "uploads", label: "Uploads (90 d)", type: "number" },
  { key: "hours", label: "Watch hours (365 d)", type: "number" },
  { key: "shorts", label: "Shorts views (90 d)", type: "number" },
];

export function WeeklyLog() {
  const [rows, setRows] = useState<WeekRow[]>([]);
  const [note, setNote] = useState("");

  const sync = useCallback(() => {
    setRows(readLog());
  }, []);

  useEffect(() => {
    sync();
    const onChange = () => sync();
    window.addEventListener(LOG_EVENT, onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener(LOG_EVENT, onChange);
      window.removeEventListener("storage", onChange);
    };
  }, [sync]);

  function updateCell(id: string, key: keyof WeekRow, value: string) {
    const next = rows.map((r) => (r.id === id ? { ...r, [key]: value } : r));
    setRows(next);
    writeLog(next, false);
  }

  function removeRow(id: string) {
    const next = rows.filter((r) => r.id !== id);
    setRows(next);
    writeLog(next, false);
  }

  function loadExample() {
    const next = EXAMPLE_ROWS.map((r) => ({ ...r }));
    setRows(next);
    writeLog(next, false);
    setNote("Loaded the worked example: 780 subscribers, then five more weeks.");
  }

  function clearLog() {
    setRows([]);
    writeLog([], false);
    setNote("Log cleared on this device.");
  }

  async function copyLog() {
    const ok = await copyText(rows.length ? logToTsv(rows) : LOG_HEADER);
    setNote(
      ok
        ? rows.length
          ? "Copied the log as tab-separated rows — paste it into Sheets, Excel or a note."
          : "Copied the column header — paste it into a sheet and fill one row per week."
        : "This browser would not copy automatically; select the table cells and copy them.",
    );
  }

  return (
    <div className="ss-tool wt-tool" data-state={rows.length ? "ready" : "idle"}>
      {rows.length ? (
        <div className="ss-scroll cmc-table-wrap">
          <table className="wt-table">
            <thead>
              <tr>
                {COLS.map((c) => (
                  <th key={c.key} scope="col">
                    {c.label}
                  </th>
                ))}
                <th scope="col">Gap to fan funding</th>
                <th scope="col">
                  <span className="wt-sr">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => {
                const fan = gapsForRow(r)[0];
                return (
                  <tr key={r.id}>
                    {COLS.map((c) => (
                      <td key={c.key}>
                        <input
                          className="wt-cell"
                          type={c.type}
                          inputMode={c.type === "number" ? "numeric" : undefined}
                          min={c.type === "number" ? 0 : undefined}
                          step={c.type === "number" ? 1 : undefined}
                          aria-label={`${c.label}, week ${ri + 1}`}
                          value={r[c.key]}
                          onChange={(e) => updateCell(r.id, c.key, e.target.value)}
                        />
                      </td>
                    ))}
                    <td className="wt-gap">{fan.verdict === "pass" ? "Met" : fan.gap.replace(/^Gap: /, "").replace(/\.$/, "")}</td>
                    <td>
                      <button
                        type="button"
                        className="ss-secondary wt-remove"
                        onClick={() => removeRow(r.id)}
                        aria-label={`Remove week ${ri + 1}`}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="wt-note">
          No weeks logged yet. Add this week in the tracker above, load the worked example, or copy the blank column
          header for a spreadsheet.
        </p>
      )}

      <div className="wt-actions">
        <button type="button" className="ss-secondary" onClick={copyLog} data-jtbd-action="copy-log">
          Copy log
        </button>
        <button type="button" className="ss-secondary" onClick={loadExample}>
          Load worked example
        </button>
        <button type="button" className="ss-secondary" onClick={clearLog}>
          Clear log
        </button>
      </div>

      <p className="ypp-status" role="status" aria-live="polite">
        {note || "One row per week, oldest first. Edit any cell; the gap column recalculates."}
      </p>
    </div>
  );
}
