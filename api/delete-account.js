import {
  buildCorsHeaders,
  checkRateLimit,
  rateLimitedResponse,
} from "./_lib/guard.js";

export const config = {
  runtime: "edge",
};

const DEFAULT_SUPABASE_URL = "https://bzavagqandxrwltaatme.supabase.co";

function corsHeaders(req) {
  return buildCorsHeaders(req, {
    methods: "POST, OPTIONS",
    cacheControl: "no-store",
    allowHeaders: "Authorization, Content-Type",
  });
}

function jsonResponse(req, payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: corsHeaders(req),
  });
}

export default async function handler(req) {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(req) });
  }

  if (req.method !== "POST") {
    return jsonResponse(req, { ok: false, error: "METHOD_NOT_ALLOWED" }, 405);
  }

  const rl = await checkRateLimit(req, { namespace: "delete-account", limit: 5, windowSec: 300 });
  if (!rl.allowed) {
    return rateLimitedResponse(req, rl, { lang: "en", methods: "POST, OPTIONS" });
  }

  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const supabaseUrl = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).trim().replace(/\/+$/, "");

  if (!serviceRoleKey) {
    return jsonResponse(
      req,
      {
        ok: false,
        error: "MISSING_SERVICE_ROLE_KEY",
        message: "Server is missing SUPABASE_SERVICE_ROLE_KEY environment variable.",
      },
      503
    );
  }

  const authHeader = req.headers.get("authorization") || req.headers.get("Authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const accessToken = match ? match[1].trim() : "";

  if (!accessToken) {
    return jsonResponse(req, { ok: false, error: "MISSING_ACCESS_TOKEN" }, 401);
  }

  try {
    // 1. Verify caller JWT and resolve authenticated user ID
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      method: "GET",
      signal: AbortSignal.timeout(10000),
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!userRes.ok) {
      return jsonResponse(req, { ok: false, error: "INVALID_SESSION" }, 401);
    }

    const userData = await userRes.json();
    const userId = userData?.id;
    if (!userId || typeof userId !== "string") {
      return jsonResponse(req, { ok: false, error: "USER_NOT_FOUND" }, 404);
    }

    // 2. Delete user via Supabase Admin API
    // profiles / profile_device_links / wargame_runs cascade delete;
    // war_room_posts / replies / votes keep anonymized rows (user_id SET NULL).
    const deleteRes = await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
      method: "DELETE",
      signal: AbortSignal.timeout(10000),
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
    });

    if (!deleteRes.ok) {
      let detail = "";
      try {
        const errBody = await deleteRes.json();
        detail = errBody?.msg || errBody?.message || errBody?.error || "";
      } catch {
        detail = `HTTP ${deleteRes.status}`;
      }
      console.error("[api/delete-account] Supabase admin delete failed:", detail);
      return jsonResponse(
        req,
        { ok: false, error: "DELETE_FAILED", message: "Failed to delete account." },
        502
      );
    }

    return jsonResponse(req, { ok: true, deleted: true });
  } catch (err) {
    console.error("[api/delete-account] Internal error:", err instanceof Error ? err.message : String(err));
    return jsonResponse(
      req,
      {
        ok: false,
        error: "INTERNAL_ERROR",
        message: "Unexpected error while deleting account.",
      },
      500
    );
  }
}
