/**
 * WHERE IS WW3? — Core Formatters, Sanitizers & Household Normalization (Strict TypeScript)
 * Pure, side-effect-minimal utilities shared across app.js, tactical-ops.js, and tests.
 */
import type { HouseholdProfile, SignalItem, SourceTierMeta } from "../../types/contracts.d.ts";

(() => {
  function escapeHtml(value: unknown): string {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeHref(url: unknown): string {
    const s = String(url || "").trim();
    if (!/^https?:\/\//i.test(s)) return "";
    return escapeHtml(s);
  }

  function clamp(val: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, val));
  }

  function formatSigned(val: unknown, suffix = ""): string {
    const num = Number(val) || 0;
    const sign = num > 0 ? "+" : "";
    return `${sign}${num.toFixed(1)}${suffix}`;
  }

  function formatTimestamp(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso ?? "");
    const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
    const dd = String(d.getUTCDate()).padStart(2, "0");
    const hh = String(d.getUTCHours()).padStart(2, "0");
    const min = String(d.getUTCMinutes()).padStart(2, "0");
    const lhh = String(d.getHours()).padStart(2, "0");
    const lmin = String(d.getMinutes()).padStart(2, "0");
    return `${mm}-${dd} ${hh}:${min}Z · ${lhh}:${lmin}L`;
  }

  function formatDualClockShort(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const uh = String(d.getUTCHours()).padStart(2, "0");
    const um = String(d.getUTCMinutes()).padStart(2, "0");
    const lh = String(d.getHours()).padStart(2, "0");
    const lm = String(d.getMinutes()).padStart(2, "0");
    return `${uh}:${um}Z / ${lh}:${lm}L`;
  }

  function getSourceTierMeta(sig: Partial<SignalItem> | null | undefined, isKo: boolean): SourceTierMeta {
    const ch = String(sig?.channel || "").toUpperCase();
    const src = String(sig?.source_name || "").toLowerCase();
    if (
      ch === "CH-05" ||
      /\b(mod|dod|nato|un |iaea|usgs|centcom|pentagon|ministry|idf|gov|embassy|state dept)\b/i.test(src)
    ) {
      return {
        cls: "is-t1",
        label: isKo ? "T1 공식" : "T1 OFFICIAL",
        title: isKo
          ? "Tier 1: 정부·국방부·국제기구 공식 발표"
          : "Tier 1: Official Government / MoD / International Agency",
      };
    }
    if (
      ch === "CH-01" ||
      /\b(reuters|ap |associated press|afp|bloomberg|bbc|ft|financial times|wsj|nyt|guardian|dw|al jazeera)\b/i.test(src)
    ) {
      return {
        cls: "is-t2",
        label: isKo ? "T2 통신·주요지" : "T2 WIRE",
        title: isKo
          ? "Tier 2: 글로벌 통신사 및 검증된 주요 외신"
          : "Tier 2: Major Wire Service & Verified News Desk",
      };
    }
    if (
      ch === "CH-03" ||
      /\b(isw|csis|rusi|rand|osint|defense|janes|38 north|aspi|fas|bellingcat)\b/i.test(src)
    ) {
      return {
        cls: "is-t3",
        label: isKo ? "T3 OSINT·연구" : "T3 OSINT",
        title: isKo
          ? "Tier 3: 국방 싱크탱크·OSINT 전문 분석"
          : "Tier 3: Defense Think-Tank & OSINT Analysis",
      };
    }
    return {
      cls: "is-t4",
      label: isKo ? "T4 시장·소셜" : "T4 FEED",
      title: isKo
        ? "Tier 4: 시장 시세·소셜 트렌드 보조 신호"
        : "Tier 4: Market Tick / Social Velocity Signal",
    };
  }

  function detectDefaultUnit(): "metric" | "us" {
    try {
      const navLang = String(navigator.language || "").toLowerCase();
      if (navLang === "en-us" || navLang.endsWith("-us")) return "us";
    } catch {
      // Ignore navigator access errors in restricted contexts
    }
    return "metric";
  }

  function normalizeHouseholdProfile(
    raw: unknown,
    fallbackUnit: "metric" | "us" = "metric"
  ): HouseholdProfile {
    const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const unitFallback: "metric" | "us" = fallbackUnit === "us" ? "us" : "metric";
    const hNum = Number(obj.horizon);
    const horizon: 3 | 14 | 60 = hNum === 14 ? 14 : hNum === 60 ? 60 : 3;
    return {
      people: Math.min(8, Math.max(1, Number(obj.people) || 2)),
      horizon,
      housing: obj.housing === "house" ? "house" : "apartment",
      unit: obj.unit === "us" || obj.unit === "metric" ? obj.unit : unitFallback,
    };
  }

  window.WW3Formatters = {
    escapeHtml,
    safeHref,
    clamp,
    formatSigned,
    formatTimestamp,
    formatDualClockShort,
    getSourceTierMeta,
    detectDefaultUnit,
    normalizeHouseholdProfile,
  };
})();
