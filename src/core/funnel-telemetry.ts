/**
 * WHERE IS WW3? — Privacy-Safe Local-First Funnel Telemetry & Operator Diagnostics
 * - Zero PII: strictly allowlists anonymous scalar event props (never emails, notes, coords, or text)
 * - Local ring buffer + aggregate counters (`localStorage` key `ww3-funnel-v1`)
 * - Same-origin zero-PII beacon (`POST /api/funnel`) for real-traffic conversion visibility
 * - Opt-in `?funnel=1` operator diagnostics overlay (zero UI footprint for normal visitors)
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
  crisisModeOpens: number;
}

const FUNNEL_STORAGE_KEY = "ww3-funnel-v1";
const FUNNEL_BEACON_ENDPOINT = "/api/funnel";
const MAX_RECENT_EVENTS = 60;
const DIAGNOSTICS_OVERLAY_ID = "ww3-funnel-diagnostics";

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
  "lang",
]);

let beaconEnabled = true;
const sentTabBeacons = new Set<string>();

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

function shouldDispatchBeacon(event: FunnelEventName, props: Record<string, string | number | boolean>): boolean {
  if (!beaconEnabled || typeof window === "undefined") return false;
  const proto = window.location?.protocol || "";
  if (proto !== "https:" && proto !== "http:") return false;
  if (event === "tab_view") {
    const tabKey = String(props.tab || "");
    if (!tabKey || sentTabBeacons.has(tabKey)) return false;
    sentTabBeacons.add(tabKey);
  }
  return true;
}

function dispatchSameOriginBeacon(record: FunnelEventRecord): void {
  if (!shouldDispatchBeacon(record.event, record.props)) return;
  const payloadObj: { event: FunnelEventName; props: Record<string, string | number | boolean> } = {
    event: record.event,
    props: { ...record.props },
  };
  if (!payloadObj.props.lang && typeof document !== "undefined") {
    const docLang = (document.documentElement?.lang || "").trim().slice(0, 8);
    if (docLang) payloadObj.props.lang = docLang;
  }
  const body = JSON.stringify(payloadObj);

  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = typeof Blob === "function" ? new Blob([body], { type: "application/json" }) : body;
      navigator.sendBeacon(FUNNEL_BEACON_ENDPOINT, blob);
      return;
    }
  } catch {
    // Fall through to keepalive fetch
  }

  try {
    if (typeof fetch === "function") {
      void fetch(FUNNEL_BEACON_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    // Ignore offline/network errors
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

  dispatchSameOriginBeacon(record);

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

  if (typeof document !== "undefined" && document.getElementById(DIAGNOSTICS_OVERLAY_ID)) {
    renderDiagnosticsContent();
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
  const crisisModeOpens = Number(c.crisis_mode_open || 0);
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
    crisisModeOpens,
  };
}

function setBeaconEnabled(enabled: boolean): void {
  beaconEnabled = Boolean(enabled);
  if (typeof document !== "undefined" && document.getElementById(DIAGNOSTICS_OVERLAY_ID)) {
    renderDiagnosticsContent();
  }
}

function isBeaconEnabled(): boolean {
  return beaconEnabled;
}

function reset(): void {
  sentTabBeacons.clear();
  try {
    localStorage.removeItem(FUNNEL_STORAGE_KEY);
  } catch {
    // Ignore
  }
  if (typeof document !== "undefined" && document.getElementById(DIAGNOSTICS_OVERLAY_ID)) {
    renderDiagnosticsContent();
  }
}

function closeDiagnostics(): void {
  if (typeof document === "undefined") return;
  const existing = document.getElementById(DIAGNOSTICS_OVERLAY_ID);
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }
}

function renderDiagnosticsContent(): void {
  if (typeof document === "undefined") return;
  const host = document.getElementById(DIAGNOSTICS_OVERLAY_ID);
  if (!host) return;
  const rates = getConversionRates();
  const summary = getSummary();

  host.textContent = "";

  const header = document.createElement("div");
  header.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;border-bottom:1px solid #263142;padding-bottom:8px;";
  const title = document.createElement("strong");
  title.textContent = "WW3 Funnel Diagnostics (Zero-PII)";
  title.style.cssText = "font-size:12px;letter-spacing:.04em;color:#f8fafc;";
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.textContent = "✕";
  closeBtn.style.cssText = "background:transparent;border:1px solid #334155;color:#cbd5e1;border-radius:4px;padding:2px 7px;cursor:pointer;font-size:11px;";
  closeBtn.addEventListener("click", closeDiagnostics);
  header.appendChild(title);
  header.appendChild(closeBtn);
  host.appendChild(header);

  const grid = document.createElement("div");
  grid.style.cssText = "display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-bottom:10px;";
  const metrics: Array<[string, string]> = [
    ["Pro Waitlist CVR", `${rates.proSubmits}/${rates.proOpens} (${rates.proSubmitRatePct}%)`],
    ["What-If Shares", String(rates.simShares)],
    ["Prep Outbound Clicks", String(rates.prepOutboundClicks)],
    ["Readiness Milestones", String(rates.readinessMilestones)],
    ["Tab Views / Total", `${rates.tabViews} / ${rates.totalEvents}`],
    ["Beacon (/api/funnel)", beaconEnabled ? "ON" : "OFF"],
  ];
  for (const [label, val] of metrics) {
    const cell = document.createElement("div");
    cell.style.cssText = "background:#111827;border:1px solid #1f2937;border-radius:6px;padding:6px 8px;";
    const lbl = document.createElement("div");
    lbl.textContent = label;
    lbl.style.cssText = "font-size:10px;color:#94a3b8;";
    const num = document.createElement("div");
    num.textContent = val;
    num.style.cssText = "font-size:13px;font-weight:700;color:#e2e8f0;margin-top:2px;";
    cell.appendChild(lbl);
    cell.appendChild(num);
    grid.appendChild(cell);
  }
  host.appendChild(grid);

  const actions = document.createElement("div");
  actions.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;";
  const btnCss = "background:#1e293b;border:1px solid #334155;color:#e2e8f0;border-radius:5px;padding:4px 8px;font-size:11px;cursor:pointer;";

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.textContent = "Copy JSON";
  copyBtn.style.cssText = btnCss;
  copyBtn.addEventListener("click", () => {
    const json = JSON.stringify({ rates, summary }, null, 2);
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(json).then(() => {
        copyBtn.textContent = "Copied!";
        setTimeout(() => { copyBtn.textContent = "Copy JSON"; }, 1400);
      }).catch(() => {});
    }
  });

  const beaconBtn = document.createElement("button");
  beaconBtn.type = "button";
  beaconBtn.textContent = beaconEnabled ? "Pause Beacon" : "Resume Beacon";
  beaconBtn.style.cssText = btnCss;
  beaconBtn.addEventListener("click", () => setBeaconEnabled(!beaconEnabled));

  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.textContent = "Reset Local";
  resetBtn.style.cssText = btnCss;
  resetBtn.addEventListener("click", reset);

  actions.appendChild(copyBtn);
  actions.appendChild(beaconBtn);
  actions.appendChild(resetBtn);
  host.appendChild(actions);

  const list = document.createElement("div");
  list.style.cssText = "max-height:170px;overflow:auto;border-top:1px solid #1f2937;padding-top:6px;font-family:monospace;font-size:10px;color:#cbd5e1;";
  const recent = summary.recent.slice(0, 12);
  if (recent.length === 0) {
    const empty = document.createElement("div");
    empty.textContent = "No events recorded in this browser yet.";
    empty.style.cssText = "color:#64748b;";
    list.appendChild(empty);
  } else {
    for (const rec of recent) {
      const row = document.createElement("div");
      row.style.cssText = "padding:2px 0;border-bottom:1px dashed #1e293b;word-break:break-all;";
      const hhmmss = (rec.ts || "").slice(11, 19);
      const propsStr = Object.keys(rec.props || {}).length ? ` ${JSON.stringify(rec.props)}` : "";
      row.textContent = `${hhmmss} ${rec.event}${propsStr}`;
      list.appendChild(row);
    }
  }
  host.appendChild(list);
}

function openDiagnostics(): void {
  if (typeof document === "undefined" || !document.body) return;
  let host = document.getElementById(DIAGNOSTICS_OVERLAY_ID);
  if (!host) {
    host = document.createElement("aside");
    host.id = DIAGNOSTICS_OVERLAY_ID;
    host.setAttribute("aria-label", "WW3 Funnel Diagnostics");
    host.style.cssText =
      "position:fixed;right:14px;bottom:14px;z-index:99999;width:330px;max-width:calc(100vw - 28px);" +
      "background:#0b1120;color:#e2e8f0;border:1px solid #334155;border-radius:10px;padding:12px;" +
      "box-shadow:0 16px 40px rgba(0,0,0,.55);font-family:system-ui,-apple-system,sans-serif;";
    document.body.appendChild(host);
  }
  renderDiagnosticsContent();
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

    window.addEventListener("ww3:readiness_milestone", (e: Event) => {
      const d = (e as CustomEvent<{ bucket?: string; action?: string }>).detail || {};
      track("readiness_milestone", {
        bucket: d.bucket || "",
        action: d.action || "milestone",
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

  try {
    if (typeof window !== "undefined" && window.location?.search) {
      const params = new URLSearchParams(window.location.search);
      if (params.get("funnel") === "1") {
        openDiagnostics();
      }
    }
  } catch {
    // Ignore URL parsing errors
  }
}

if (typeof window !== "undefined") {
  window.WW3Funnel = {
    FUNNEL_STORAGE_KEY,
    sanitizeFunnelProps,
    track,
    getSummary,
    getConversionRates,
    setBeaconEnabled,
    isBeaconEnabled,
    openDiagnostics,
    closeDiagnostics,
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
