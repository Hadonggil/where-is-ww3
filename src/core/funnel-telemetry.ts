/**
 * WHERE IS WW3? — Privacy-Safe Local-First Funnel Telemetry
 * - Zero PII: strictly allowlists anonymous scalar event props (never emails, notes, coords, or text)
 * - Local ring buffer + aggregate counters (`localStorage` key `ww3-funnel-v1`)
 * - Optional Plausible / GA4 pass-through when configured
 */

export type FunnelEventName =
  | "tab_view"
  | "readiness_milestone"
  | "sim_share"
  | "pro_waitlist_open"
  | "pro_waitlist_submit"
  | "prep_outbound_click"
  | "crisis_mode_open";

export interface FunnelEventRecord {
  ts: string;
  event: FunnelEventName;
  props: Record<string, string | number | boolean>;
}

export interface FunnelStore {
  version: 1;
  firstSeen: string;
  counts: Record<string, number>;
  recent: FunnelEventRecord[];
}

export interface FunnelConversionRates {
  totalEvents: number;
  tabViews: number;
  simShares: number;
  proOpens: number;
  proSubmits: number;
  proSubmitRatePct: number;
  prepOutboundClicks: number;
  readinessMilestones: number;
}

const FUNNEL_STORAGE_KEY = "ww3-funnel-v1";
const MAX_RECENT_EVENTS = 60;

const ALLOWED_EVENTS = new Set<string>([
  "tab_view",
  "readiness_milestone",
  "sim_share",
  "pro_waitlist_open",
  "pro_waitlist_submit",
  "prep_outbound_click",
  "crisis_mode_open",
]);

const ALLOWED_PROP_KEYS = new Set<string>([
  "tab",
  "action",
  "tier",
  "featureCount",
  "itemId",
  "merchant",
  "bucket",
  "hazardId",
  "synced",
]);

function sanitizeFunnelProps(raw?: Record<string, unknown>): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [k, v] of Object.entries(raw)) {
    if (!ALLOWED_PROP_KEYS.has(k)) continue;
    if (typeof v === "boolean") {
      out[k] = v;
    } else if (typeof v === "number" && Number.isFinite(v)) {
      out[k] = v;
    } else if (typeof v === "string") {
      const clean = v.trim().slice(0, 48);
      if (clean) out[k] = clean;
    }
  }
  return out;
}

function loadStore(): FunnelStore {
  try {
    const raw = localStorage.getItem(FUNNEL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FunnelStore>;
      if (parsed && parsed.version === 1 && parsed.counts && typeof parsed.counts === "object") {
        return {
          version: 1,
          firstSeen: typeof parsed.firstSeen === "string" ? parsed.firstSeen : new Date().toISOString(),
          counts: { ...parsed.counts },
          recent: Array.isArray(parsed.recent) ? parsed.recent.slice(0, MAX_RECENT_EVENTS) : [],
        };
      }
    }
  } catch {
    // Ignore corrupt or restricted storage
  }
  return {
    version: 1,
    firstSeen: new Date().toISOString(),
    counts: {},
    recent: [],
  };
}

function saveStore(store: FunnelStore): void {
  try {
    localStorage.setItem(FUNNEL_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors
  }
}

function track(eventName: FunnelEventName | string, rawProps?: Record<string, unknown>): FunnelEventRecord | null {
  if (!ALLOWED_EVENTS.has(eventName)) return null;
  const event = eventName as FunnelEventName;
  const props = sanitizeFunnelProps(rawProps);
  const record: FunnelEventRecord = {
    ts: new Date().toISOString(),
    event,
    props,
  };

  const store = loadStore();
  store.counts[event] = (Number(store.counts[event]) || 0) + 1;
  store.recent = [record, ...store.recent].slice(0, MAX_RECENT_EVENTS);
  saveStore(store);

  if (typeof window !== "undefined") {
    try {
      if (typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("ww3:funnel", { detail: record }));
      }
    } catch {
      // Ignore in non-DOM test contexts
    }
    try {
      if (typeof window.plausible === "function") {
        window.plausible(`ww3_${event}`, { props });
      }
    } catch {
      // Ignore third-party hook errors
    }
    try {
      if (typeof window.gtag === "function") {
        window.gtag("event", `ww3_${event}`, props);
      }
    } catch {
      // Ignore third-party hook errors
    }
  }

  return record;
}

function getSummary(): FunnelStore {
  return loadStore();
}

function getConversionRates(): FunnelConversionRates {
  const store = loadStore();
  const c = store.counts;
  const tabViews = Number(c.tab_view || 0);
  const simShares = Number(c.sim_share || 0);
  const proOpens = Number(c.pro_waitlist_open || 0);
  const proSubmits = Number(c.pro_waitlist_submit || 0);
  const prepOutboundClicks = Number(c.prep_outbound_click || 0);
  const readinessMilestones = Number(c.readiness_milestone || 0);
  const totalEvents = Object.values(c).reduce((sum, n) => sum + (Number(n) || 0), 0);
  const proSubmitRatePct = proOpens > 0 ? Math.round((proSubmits / proOpens) * 1000) / 10 : 0;

  return {
    totalEvents,
    tabViews,
    simShares,
    proOpens,
    proSubmits,
    proSubmitRatePct,
    prepOutboundClicks,
    readinessMilestones,
  };
}

function reset(): void {
  try {
    localStorage.removeItem(FUNNEL_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

let funnelBound = false;

function initFunnelTelemetry(): void {
  if (funnelBound || typeof document === "undefined") return;
  funnelBound = true;

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("ww3:tabchange", (e: Event) => {
      const tab = (e as CustomEvent<{ tab?: string }>).detail?.tab;
      if (tab) track("tab_view", { tab });
    });

    window.addEventListener("ww3:prep_click", (e: Event) => {
      const d = (e as CustomEvent<{ itemId?: string; tier?: string; merchant?: string }>).detail || {};
      track("prep_outbound_click", {
        itemId: d.itemId || "",
        tier: d.tier || "",
        merchant: d.merchant || "",
      });
    });
  }

  document.addEventListener("click", (e) => {
    const target = e.target as HTMLElement | null;
    if (!target || typeof target.closest !== "function") return;
    if (target.closest("#btn-sim-copy-brief")) {
      track("sim_share", { action: "brief_copy" });
    } else if (target.closest("#btn-sim-copy-url")) {
      track("sim_share", { action: "url_copy" });
    } else if (target.closest("#btn-sim-preview-card")) {
      track("sim_share", { action: "og_card_preview" });
    } else if (target.closest("#btn-open-pro-waitlist") || target.closest("[data-open-pro-waitlist]")) {
      track("pro_waitlist_open", { action: "modal_open" });
    } else if (target.closest("#btn-crisis-mode")) {
      track("crisis_mode_open", { action: "header_btn" });
    }
  });
}

if (typeof window !== "undefined") {
  window.WW3Funnel = {
    FUNNEL_STORAGE_KEY,
    sanitizeFunnelProps,
    track,
    getSummary,
    getConversionRates,
    reset,
    initFunnelTelemetry,
  };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initFunnelTelemetry, { once: true });
    } else {
      initFunnelTelemetry();
    }
  }
}

export {};
