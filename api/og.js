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

export default function handler(req) {
  const { searchParams } = new URL(req.url);
  const rawScore = Number.parseFloat(searchParams.get("score") || "40.0");
  const score = Number.isFinite(rawScore) ? Math.min(100, Math.max(0, rawScore)).toFixed(1) : "40.0";
  const seen = new Set();
  const scenarios = (searchParams.get("s") || "")
    .split(",")
    .map((s) => s.trim())
    .filter((id) => {
      if (!Object.prototype.hasOwnProperty.call(ALLOWED_SCENARIOS, id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    })
    .slice(0, 4)
    .map((id) => ALLOWED_SCENARIOS[id]);

  return new ImageResponse(
    {
      type: "div",
      props: {
        style: {
          width: "1200px",
          height: "630px",
          backgroundColor: "#0b0d10",
          padding: "56px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          fontFamily: "sans-serif",
          color: "#f1f5f9",
        },
        children: [
          {
            type: "div",
            props: {
              style: { display: "flex", justifyContent: "space-between", fontSize: "24px", color: "#ef4444", fontWeight: 700 },
              children: ["WHERE IS WW3? · 0% PEACE → 100% WW3 OUTBREAK", "OSINT + WAR-RISK TAPE"],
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
                    style: { fontSize: "120px", fontWeight: 800, color: "#f8fafc", lineHeight: 1 },
                    children: `${score}%`,
                  },
                },
                {
                  type: "div",
                  props: {
                    style: { fontSize: "28px", marginTop: "20px", color: "#f59e0b" },
                    children:
                      scenarios.length > 0
                        ? `What-If Triggers: ${scenarios.join(" + ")}`
                        : "100% = Formal World War III Declaration · Live OSINT & War-Risk Index.",
                  },
                },
              ],
            },
          },
          {
            type: "div",
            props: {
              style: { fontSize: "20px", color: "#64748b" },
              children: "Live Wire · Defense Press · 5 OSINT Telegrams · YouTube · Crude/Gold/VIX/Defense Tape",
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
