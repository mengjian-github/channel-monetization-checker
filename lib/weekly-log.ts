export type WeekRow = {
  id: string;
  weekEnding: string;
  subs: string;
  uploads: string;
  hours: string;
  shorts: string;
};

export type DoorResult = {
  id: string;
  title: string;
  verdict: "pass" | "fail" | "unknown";
  gap: string;
};

export const LOG_KEY = "cmc:weekly-log";
export const LOG_EVENT = "cmc:weekly-log-change";
export const SAVED_KEY = "cmc:saved-channel";

export const fmt = (n: number) => new Intl.NumberFormat("en-US").format(Math.round(n));

export const fmtCompact = (n: number) => {
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  return fmt(n);
};

export function parseNum(v: string): number | null {
  const t = String(v ?? "").replace(/[,\s_]/g, "");
  if (t === "") return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

type Door = {
  id: string;
  title: string;
  subs: number;
  uploads: number | null;
  hours: number;
  shorts: number;
};

const DOORS: Door[] = [
  { id: "fan", title: "Fan funding, now", subs: 500, uploads: 3, hours: 3000, shorts: 3_000_000 },
  { id: "ad-now", title: "Ad revenue, now", subs: 1000, uploads: null, hours: 4000, shorts: 10_000_000 },
  { id: "ad-2027", title: "Ad revenue, from 1 February 2027", subs: 1000, uploads: null, hours: 8000, shorts: 20_000_000 },
];

export function gapsFor(subs: number | null, uploads: number | null, hours: number | null, shorts: number | null): DoorResult[] {
  return DOORS.map((d) => {
    if (subs == null || hours == null || shorts == null || (d.uploads != null && uploads == null)) {
      return { id: d.id, title: d.title, verdict: "unknown" as const, gap: "Enter all four numbers to score this door." };
    }
    const subsOk = subs >= d.subs;
    const uploadsOk = d.uploads == null ? true : (uploads as number) >= d.uploads;
    const hoursOk = hours >= d.hours;
    const shortsOk = shorts >= d.shorts;
    const pass = subsOk && uploadsOk && (hoursOk || shortsOk);
    const parts: string[] = [];
    if (!subsOk) parts.push(`${fmt(d.subs - subs)} more subscribers`);
    if (d.uploads != null && !uploadsOk) parts.push(`${d.uploads - (uploads as number)} more public uploads`);
    if (!hoursOk && !shortsOk) {
      parts.push(`${fmt(d.hours - hours)} more watch hours or ${fmtCompact(d.shorts - shorts)} more Shorts views`);
    }
    return {
      id: d.id,
      title: d.title,
      verdict: pass ? ("pass" as const) : ("fail" as const),
      gap: pass ? "Every requirement for this door is met." : `Gap: ${parts.join(", ")}.`,
    };
  });
}

export function gapsForRow(row: WeekRow): DoorResult[] {
  return gapsFor(parseNum(row.subs), parseNum(row.uploads), parseNum(row.hours), parseNum(row.shorts));
}

export function newId(): string {
  return `w-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function readLog(): WeekRow[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOG_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === "object")
      .map((r) => ({
        id: typeof r.id === "string" ? r.id : newId(),
        weekEnding: typeof r.weekEnding === "string" ? r.weekEnding : "",
        subs: typeof r.subs === "string" ? r.subs : "",
        uploads: typeof r.uploads === "string" ? r.uploads : "",
        hours: typeof r.hours === "string" ? r.hours : "",
        shorts: typeof r.shorts === "string" ? r.shorts : "",
      }));
  } catch {
    return [];
  }
}

export function writeLog(rows: WeekRow[], notify = true): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOG_KEY, JSON.stringify(rows));
  } catch {
    /* storage unavailable */
  }
  if (notify) window.dispatchEvent(new Event(LOG_EVENT));
}

export const LOG_HEADER = "Week ending\tSubscribers\tPublic uploads (90 days)\tWatch hours (365 days)\tShorts views (90 days)";

export function logToTsv(rows: WeekRow[]): string {
  const lines = rows.map((r) => [r.weekEnding, r.subs, r.uploads, r.hours, r.shorts].join("\t"));
  return [LOG_HEADER, ...lines].join("\n");
}

export function todayIso(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export const EXAMPLE_ROWS: WeekRow[] = [
  { id: "ex-1", weekEnding: "2027-03-01", subs: "780", uploads: "2", hours: "2180", shorts: "640000" },
  { id: "ex-2", weekEnding: "2027-03-08", subs: "803", uploads: "3", hours: "2402", shorts: "705000" },
  { id: "ex-3", weekEnding: "2027-03-15", subs: "829", uploads: "4", hours: "2557", shorts: "742000" },
  { id: "ex-4", weekEnding: "2027-03-22", subs: "861", uploads: "4", hours: "2501", shorts: "731000" },
  { id: "ex-5", weekEnding: "2027-03-29", subs: "894", uploads: "5", hours: "2690", shorts: "812000" },
  { id: "ex-6", weekEnding: "2027-04-05", subs: "921", uploads: "5", hours: "2905", shorts: "866000" },
];

export function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => false);
  }
  return Promise.resolve(false);
}
