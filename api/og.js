import { ImageResponse } from "@vercel/og";

export const config = {
  runtime: "edge",
};

const ALLOWED_SCENARIOS = Object.freeze({
  gulf_refinery_drone: "Gulf Refinery Strike",
  ukraine_winter_grid: "Ukraine Winter Grid Blitz",
  taiwan_grayzone_boarding: "Taiwan Gray-Zone Boarding",
  dprk_nuke_nll_provocation: "DPRK Nuke / NLL Clash",
  major_grid_ransomware: "Port & Bank Cyber Paralysis",
  hormuz_tanker_standoff: "Hormuz Tanker Standoff",
  nato_airspace_incident: "NATO Airspace Shootdown",
  us_china_tech_embargo: "US–China Tech & Mineral Ban",
  taiwan_full_blockade: "Taiwan Full Blockade",
  direct_clash: "Great-Power Direct Clash",
  ukraine_holiday_ceasefire: "Ukraine Ceasefire Pact",
  redsea_maritime_deal: "Red Sea Safe Corridor",
  us_china_hotline_truce: "US–China Hotline Truce",
});

function clampNum(raw, fallback, min, max) {
  const n = Number.parseFloat(raw ?? "");
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function fmtSigned(val, suffix) {
  const rounded = Math.round(val * 10) / 10;
  if (Math.abs(rounded) < 0.05) return `0.0${suffix}`;
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(1)}${suffix}`;
}

function extractAllowedScenarios(rawParam) {
  const seen = new Set();
  return String(rawParam || "")
    .split(",")
    .map((s) => s.trim())
    .filter((id) => {
      if (!Object.prototype.hasOwnProperty.call(ALLOWED_SCENARIOS, id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .slice(0, 4)
    .map((id) => ALLOWED_SCENARIOS[id]);
}

export function parseSimCardParams(searchParams) {
  const base = clampNum(searchParams.get("base"), 40.0, 0, 100);
  const score = clampNum(searchParams.get("score"), base, 0, 100);
  const delta = Math.round((score - base) * 10) / 10;
  const prob = clampNum(searchParams.get("prob"), Math.min(95, Math.max(1, score * 0.4)), 0, 100);
  const rawStage = Number.parseInt(searchParams.get("stage") || "", 10);
  const derivedStage = score >= 85 ? 5 : score >= 65 ? 4 : score >= 45 ? 3 : score >= 25 ? 2 : 1;
  const stage = Number.isFinite(rawStage) ? Math.min(5, Math.max(1, rawStage)) : derivedStage;
  const brent = clampNum(searchParams.get("brent"), 0, -50, 100);
  const krw = clampNum(searchParams.get("krw"), 0, -30, 50);
  const gold = clampNum(searchParams.get("gold"), 0, -30, 60);
  const vix = clampNum(searchParams.get("vix"), 0, -20, 60);
  const capUnlocked = searchParams.get("cap") === "1";
  const scenarios = extractAllowedScenarios(searchParams.get("s"));

  return { base, score, delta, prob, stage, brent, krw, gold, vix, capUnlocked, scenarios };
}

function renderSimulatorCard(searchParams) {
  const spec = parseSimCardParams(searchParams);
  const isEsc = spec.delta > 0.05;
  const isDeesc = spec.delta < -0.05;
  const scoreAccent = spec.score >= 65 ? "#ef4444" : spec.score >= 45 ? "#f59e0b" : "#38bdf8";
  const deltaBg = isEsc ? "#7f1d1d" : isDeesc ? "#064e3b" : "#1e293b";
  const deltaColor = isEsc ? "#fca5a5" : isDeesc ? "#6ee7b7" : "#cbd5e1";

  const shockCards = [
    { label: "BRENT CRUDE", val: fmtSigned(spec.brent, "%"), num: spec.brent },
    { label: "USD / KRW", val: fmtSigned(spec.krw, "%"), num: spec.krw },
    { label: "GOLD FUTURES", val: fmtSigned(spec.gold, "%"), num: spec.gold },
    { label: "VOLATILITY (VIX)", val: fmtSigned(spec.vix, "pt"), num: spec.vix },
  ];

  return new ImageResponse(
    {
      type: "div",
      props: {
        style: {
          width: "1200px",
          height: "630px",
          backgroundColor: "#0b0d10",
          padding: "48px 54px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          fontFamily: "sans-serif",
          color: "#f1f5f9",
          border: "2px solid #1e293b",
        },
        children: [
          {
            type: "div",
            props: {
              style: { display: "flex", justifyContent: "space-between", alignItems: "center" },
              children: [
                {
                  type: "div",
                  props: {
                    style: { fontSize: "21px", fontWeight: 700, color: "#f59e0b", letterSpacing: "0.08em" },
                    children: "WHERE IS WW3? · WHAT-IF ESCALATION SIMULATOR",
                  },
                },
                {
                  type: "div",
                  props: {
                    style: { display: "flex", gap: "10px", alignItems: "center" },
                    children: [
                      ...(spec.capUnlocked
                        ? [
                            {
                              type: "div",
                              props: {
                                style: {
                                  fontSize: "16px",
                                  fontWeight: 700,
                                  color: "#fca5a5",
                                  border: "1px solid #ef4444",
                                  padding: "6px 12px",
                                  borderRadius: "6px",
                                },
                                children: "55% CAP UNLOCKED",
                              },
                            },
                          ]
                        : []),
                      {
                        type: "div",
                        props: {
                          style: {
                            fontSize: "17px",
                            fontWeight: 800,
                            color: "#0b0d10",
                            backgroundColor: scoreAccent,
                            padding: "6px 16px",
                            borderRadius: "6px",
                          },
                          children: `STAGE ${spec.stage}`,
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            type: "div",
            props: {
              style: { display: "flex", flexDirection: "column", gap: "18px" },
              children: [
                {
                  type: "div",
                  props: {
                    style: { display: "flex", alignItems: "baseline", gap: "20px" },
                    children: [
                      {
                        type: "div",
                        props: {
                          style: { fontSize: "54px", fontWeight: 700, color: "#94a3b8" },
                          children: `${spec.base.toFixed(1)}%`,
                        },
                      },
                      {
                        type: "div",
                        props: {
                          style: { fontSize: "44px", fontWeight: 700, color: "#475569" },
                          children: "→",
                        },
                      },
                      {
                        type: "div",
                        props: {
                          style: { fontSize: "88px", fontWeight: 800, color: scoreAccent, lineHeight: 1 },
                          children: `${spec.score.toFixed(1)}%`,
                        },
                      },
                      {
                        type: "div",
                        props: {
                          style: {
                            fontSize: "28px",
                            fontWeight: 800,
                            color: deltaColor,
                            backgroundColor: deltaBg,
                            padding: "8px 18px",
                            borderRadius: "8px",
                          },
                          children: fmtSigned(spec.delta, "p"),
                        },
                      },
                      {
                        type: "div",
                        props: {
                          style: {
                            fontSize: "22px",
                            fontWeight: 700,
                            color: "#cbd5e1",
                            marginLeft: "auto",
                          },
                          children: `12M PROB ~${spec.prob.toFixed(1)}%`,
                        },
                      },
                    ],
                  },
                },
                {
                  type: "div",
                  props: {
                    style: { display: "flex", flexWrap: "wrap", gap: "10px" },
                    children:
                      spec.scenarios.length > 0
                        ? spec.scenarios.map((title) => ({
                            type: "div",
                            props: {
                              style: {
                                fontSize: "18px",
                                fontWeight: 600,
                                color: "#f8fafc",
                                backgroundColor: "#161d29",
                                border: "1px solid #334155",
                                padding: "6px 14px",
                                borderRadius: "999px",
                              },
                              children: title,
                            },
                          }))
                        : [
                            {
                              type: "div",
                              props: {
                                style: { fontSize: "20px", color: "#94a3b8" },
                                children: "Live Geopolitical Escalation & Market Shock Stress Test",
                              },
                            },
                          ],
                  },
                },
                {
                  type: "div",
                  props: {
                    style: { display: "flex", gap: "16px", marginTop: "6px" },
                    children: shockCards.map((c) => {
                      const valColor = c.num > 0.05 ? "#f87171" : c.num < -0.05 ? "#34d399" : "#94a3b8";
                      return {
                        type: "div",
                        props: {
                          style: {
                            flex: 1,
                            backgroundColor: "#11161f",
                            border: "1px solid #263142",
                            borderRadius: "10px",
                            padding: "18px 20px",
                            display: "flex",
                            flexDirection: "column",
                            gap: "6px",
                          },
                          children: [
                            {
                              type: "div",
                              props: {
                                style: { fontSize: "15px", fontWeight: 700, color: "#94a3b8" },
                                children: c.label,
                              },
                            },
                            {
                              type: "div",
                              props: {
                                style: { fontSize: "34px", fontWeight: 800, color: valColor },
                                children: c.val,
                              },
                            },
                          ],
                        },
                      };
                    }),
                  },
                },
              ],
            },
          },
          {
            type: "div",
            props: {
              style: { display: "flex", justifyContent: "space-between", fontSize: "19px", color: "#94a3b8" },
              children: [
                "Data-driven stress test · Prepare calmly, never panic.",
                "where-is-ww3.vercel.app/simulator",
              ],
            },
          },
        ],
      },
    },
    {
      width: 1200,
      height: 630,
      headers: {
        "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      },
    }
  );
}

function renderReadinessCard(searchParams) {
  const rawPeople = Number.parseInt(searchParams.get("p") || "2", 10);
  const people = Number.isFinite(rawPeople) ? Math.min(12, Math.max(1, rawPeople)) : 2;
  const rawDays = Number.parseInt(searchParams.get("d") || "3", 10);
  const days = rawDays === 60 ? 60 : rawDays === 14 ? 14 : 3;
  const housing = searchParams.get("h") === "house" ? "House / Suburban" : "Apartment / Urban";
  const rawZero = Number.parseInt(searchParams.get("z") || "0", 10);
  const zeroDone = Number.isFinite(rawZero) ? Math.min(5, Math.max(0, rawZero)) : 0;

  const horizonLabel = days === 3 ? "72 HOURS" : days === 14 ? "14 DAYS" : "60 DAYS";
  const waterL = people * Math.min(days, 14) * 3;
  const waterGal = Math.round(waterL * 0.264172);
  const waterSub = days === 60 ? "14d stored + filter" : "3L / person / day";
  const totalKcal = people * days * 2000;
  const powerLabel = days === 3 ? `${people * 20}k mAh` : days === 14 ? "500Wh + Solar" : "1kWh+ Solar";

  return new ImageResponse(
    {
      type: "div",
      props: {
        style: {
          width: "1200px",
          height: "630px",
          backgroundColor: "#0b0d10",
          padding: "52px 56px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          fontFamily: "sans-serif",
          color: "#f1f5f9",
          border: "2px solid #1e293b",
        },
        children: [
          {
            type: "div",
            props: {
              style: { display: "flex", justifyContent: "space-between", alignItems: "center" },
              children: [
                {
                  type: "div",
                  props: {
                    style: { fontSize: "22px", fontWeight: 700, color: "#10b981", letterSpacing: "0.08em" },
                    children: "WHERE IS WW3? · GLOBAL READINESS OS",
                  },
                },
                {
                  type: "div",
                  props: {
                    style: {
                      fontSize: "18px",
                      fontWeight: 700,
                      color: "#0b0d10",
                      backgroundColor: "#10b981",
                      padding: "6px 16px",
                      borderRadius: "6px",
                    },
                    children: "PREPARED CALM · ALL-HAZARDS",
                  },
                },
              ],
            },
          },
          {
            type: "div",
            props: {
              style: { display: "flex", flexDirection: "column", gap: "22px" },
              children: [
                {
                  type: "div",
                  props: {
                    style: { fontSize: "52px", fontWeight: 800, color: "#f8fafc", lineHeight: 1.1 },
                    children: `${people}-Person · ${horizonLabel} Household Plan`,
                  },
                },
                {
                  type: "div",
                  props: {
                    style: { fontSize: "22px", color: "#94a3b8" },
                    children: `Profile: ${housing} · Zero-Cost Baseline: ${zeroDone}/5 Complete · FEMA / MSB / BBK Aligned`,
                  },
                },
                {
                  type: "div",
                  props: {
                    style: { display: "flex", gap: "20px", marginTop: "8px" },
                    children: [
                      {
                        type: "div",
                        props: {
                          style: {
                            flex: 1,
                            backgroundColor: "#11161f",
                            border: "1px solid #263142",
                            borderRadius: "10px",
                            padding: "20px 24px",
                            display: "flex",
                            flexDirection: "column",
                            gap: "6px",
                          },
                          children: [
                            { type: "div", props: { style: { fontSize: "16px", color: "#94a3b8", fontWeight: 700 }, children: "DRINKING WATER" } },
                            { type: "div", props: { style: { fontSize: "38px", color: "#38bdf8", fontWeight: 800 }, children: `${waterL}L (${waterGal} gal)` } },
                            { type: "div", props: { style: { fontSize: "16px", color: "#64748b" }, children: waterSub } },
                          ],
                        },
                      },
                      {
                        type: "div",
                        props: {
                          style: {
                            flex: 1,
                            backgroundColor: "#11161f",
                            border: "1px solid #263142",
                            borderRadius: "10px",
                            padding: "20px 24px",
                            display: "flex",
                            flexDirection: "column",
                            gap: "6px",
                          },
                          children: [
                            { type: "div", props: { style: { fontSize: "16px", color: "#94a3b8", fontWeight: 700 }, children: "FOOD RESERVE" } },
                            { type: "div", props: { style: { fontSize: "38px", color: "#f59e0b", fontWeight: 800 }, children: `${totalKcal.toLocaleString()} kcal` } },
                            { type: "div", props: { style: { fontSize: "16px", color: "#64748b" }, children: "2,000 kcal / person / day" } },
                          ],
                        },
                      },
                      {
                        type: "div",
                        props: {
                          style: {
                            flex: 1,
                            backgroundColor: "#11161f",
                            border: "1px solid #263142",
                            borderRadius: "10px",
                            padding: "20px 24px",
                            display: "flex",
                            flexDirection: "column",
                            gap: "6px",
                          },
                          children: [
                            { type: "div", props: { style: { fontSize: "16px", color: "#94a3b8", fontWeight: 700 }, children: "BACKUP POWER" } },
                            { type: "div", props: { style: { fontSize: "38px", color: "#10b981", fontWeight: 800 }, children: powerLabel } },
                            { type: "div", props: { style: { fontSize: "16px", color: "#64748b" }, children: "Grid-down readiness" } },
                          ],
                        },
                      },
                    ],
                  },
                },
              ],
            },
          },
          {
            type: "div",
            props: {
              style: { display: "flex", justifyContent: "space-between", fontSize: "20px", color: "#94a3b8" },
              children: [
                "History warns us. Prepare calmly — live today with gratitude, not fear.",
                "where-is-ww3.vercel.app/prep",
              ],
            },
          },
        ],
      },
    },
    {
      width: 1200,
      height: 630,
      headers: {
        "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      },
    }
  );
}

export default function handler(req) {
  if (req?.method && req.method !== "GET" && req.method !== "HEAD") {
    return new Response(JSON.stringify({ ok: false, error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json; charset=utf-8", "Allow": "GET, HEAD", "Cache-Control": "no-store" },
    });
  }

  let searchParams;
  try {
    ({ searchParams } = new URL(req.url));
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "Invalid request URL" }), {
      status: 400,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  const mode = searchParams.get("mode");
  if (mode === "readiness") {
    return renderReadinessCard(searchParams);
  }
  if (mode === "sim") {
    return renderSimulatorCard(searchParams);
  }

  const rawScore = Number.parseFloat(searchParams.get("score") || "40.0");
  const hasExplicitScore = searchParams.has("score");
  const score = Number.isFinite(rawScore) ? Math.min(100, Math.max(0, rawScore)).toFixed(1) : "40.0";
  const scenarios = extractAllowedScenarios(searchParams.get("s"));

  return new ImageResponse(
    {
      type: "div",
      props: {
        style: {
          width: "1200px",
          height: "630px",
          backgroundColor: "#0b0d10",
          padding: "52px 56px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          fontFamily: "sans-serif",
          color: "#f1f5f9",
          border: "2px solid #1e293b",
        },
        children: [
          {
            type: "div",
            props: {
              style: { display: "flex", justifyContent: "space-between", alignItems: "center" },
              children: [
                {
                  type: "div",
                  props: {
                    style: { fontSize: "22px", fontWeight: 700, color: "#f59e0b", letterSpacing: "0.08em" },
                    children: "WHERE IS WW3? · GLOBAL READINESS OS",
                  },
                },
                {
                  type: "div",
                  props: {
                    style: {
                      fontSize: "18px",
                      fontWeight: 700,
                      color: "#10b981",
                      border: "1px solid #10b981",
                      padding: "6px 14px",
                      borderRadius: "6px",
                    },
                    children: "PREPARED CALM · NOT PANIC",
                  },
                },
              ],
            },
          },
          {
            type: "div",
            props: {
              style: { display: "flex", flexDirection: "column" },
              children: [
                {
                  type: "div",
                  props: {
                    style: { fontSize: hasExplicitScore || scenarios.length > 0 ? "112px" : "68px", fontWeight: 800, color: "#f8fafc", lineHeight: 1.05 },
                    children: hasExplicitScore || scenarios.length > 0 ? `${score} / 100` : "Civilian Geopolitical & All-Hazards Readiness OS",
                  },
                },
                {
                  type: "div",
                  props: {
                    style: { fontSize: "26px", marginTop: "22px", color: scenarios.length > 0 ? "#f59e0b" : "#cbd5e1", lineHeight: 1.4 },
                    children:
                      scenarios.length > 0
                        ? `What-If Triggers: ${scenarios.join(" + ")}`
                        : "History warns us. Prepare calmly — live today with gratitude, not fear.",
                  },
                },
              ],
            },
          },
          {
            type: "div",
            props: {
              style: { fontSize: "20px", color: "#64748b" },
              children: "Live OSINT Clarity · Zero-Cost Baseline · 72h–60d Family Planner · Global Shelters · Offline PWA",
            },
          },
        ],
      },
    },
    {
      width: 1200,
      height: 630,
      headers: {
        "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      },
    }
  );
}
