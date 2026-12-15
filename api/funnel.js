export const config = {
  runtime: "edge",
};

const MAX_BODY_BYTES = 2048;

export const ALLOWED_FUNNEL_EVENTS = new Set([
  "tab_view",
  "readiness_milestone",
  "sim_share",
  "pro_waitlist_open",
  "pro_waitlist_submit",
  "prep_outbound_click",
  "crisis_mode_open",
]);

export const ALLOWED_FUNNEL_PROP_KEYS = new Set([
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

/**
 * Strictly validates and strips PII from an incoming funnel event payload.
 * Only allowlisted event names and scalar allowlisted props survive.
 */
export function validateFunnelPayload(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "INVALID_PAYLOAD" };
  }
  const event = typeof raw.event === "string" ? raw.event.trim() : "";
  if (!ALLOWED_FUNNEL_EVENTS.has(event)) {
    return { ok: false, error: "UNKNOWN_EVENT" };
  }

  const props = {};
  if (raw.props && typeof raw.props === "object" && !Array.isArray(raw.props)) {
    for (const [k, v] of Object.entries(raw.props)) {
      if (!ALLOWED_FUNNEL_PROP_KEYS.has(k)) continue;
      if (typeof v === "boolean") {
        props[k] = v;
      } else if (typeof v === "number" && Number.isFinite(v)) {
        props[k] = v;
      } else if (typeof v === "string") {
        const clean = v.trim().slice(0, 48);
        if (clean) props[k] = clean;
      }
    }
  }

  return { ok: true, event, props };
}

function corsHeaders() {
  return {
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "https://where-is-ww3.vercel.app",
    Vary: "Origin",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

export default async function handler(req) {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "METHOD_NOT_ALLOWED" }), {
      status: 405,
      headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders() },
    });
  }

  const contentLength = Number(req.headers.get("content-length") || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return new Response(JSON.stringify({ ok: false, error: "PAYLOAD_TOO_LARGE" }), {
      status: 413,
      headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders() },
    });
  }

  let text = "";
  try {
    text = await req.text();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "READ_FAILED" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders() },
    });
  }

  if (!text || text.length > MAX_BODY_BYTES) {
    return new Response(JSON.stringify({ ok: false, error: "PAYLOAD_TOO_LARGE" }), {
      status: 413,
      headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders() },
    });
  }

  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "INVALID_JSON" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders() },
    });
  }

  const checked = validateFunnelPayload(parsed);
  if (!checked.ok) {
    return new Response(JSON.stringify({ ok: false, error: checked.error }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders() },
    });
  }

  // Emit single-line structured JSON to Vercel Runtime Logs (zero IP/email/cookie/UA).
  console.log(
    JSON.stringify({
      tag: "WW3_FUNNEL",
      ts: new Date().toISOString(),
      event: checked.event,
      props: checked.props,
    })
  );

  return new Response(null, { status: 204, headers: corsHeaders() });
}
