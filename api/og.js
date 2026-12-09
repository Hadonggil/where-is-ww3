import { ImageResponse } from "@vercel/og";

export const config = {
  runtime: "edge",
};

export default function handler(req) {
  const { searchParams } = new URL(req.url);
  const rawScore = Number.parseFloat(searchParams.get("score") || "62.6");
  const score = Number.isFinite(rawScore) ? Math.min(100, Math.max(0, rawScore)).toFixed(1) : "62.6";
  const scenarios = (searchParams.get("s") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 4);

  return new ImageResponse(
    {
      type: "div",
      props: {
        style: {
          width: "1200px",
          height: "630px",
          backgroundColor: "#f6f5f1",
          padding: "56px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          fontFamily: "sans-serif",
          color: "#181817",
        },
        children: [
          {
            type: "div",
            props: {
              style: { display: "flex", justifyContent: "space-between", fontSize: "24px", color: "#5d5c56" },
              children: ["WHERE IS WW3? · GLOBAL ESCALATION TRACKER", "WHAT-IF PREVIEW"],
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
                    style: { fontSize: "108px", fontWeight: 700, color: "#b92b27", lineHeight: 1 },
                    children: `${score}%`,
                  },
                },
                {
                  type: "div",
                  props: {
                    style: { fontSize: "28px", marginTop: "20px", color: "#181817" },
                    children:
                      scenarios.length > 0
                        ? `적용 시나리오: ${scenarios.join(" · ")}`
                        : "글로벌 확전 위기 지수 현황",
                  },
                },
              ],
            },
          },
          {
            type: "div",
            props: {
              style: { fontSize: "20px", color: "#8a8880" },
              children: "공개 뉴스 · 시장 변동성 · OSINT · 유튜브/트렌드 기반 상대 긴장도 지표",
            },
          },
        ],
      },
    },
    {
      width: 1200,
      height: 630,
    }
  );
}
