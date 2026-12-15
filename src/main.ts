/**
 * WHERE IS WW3? — Canonical Vite + TypeScript Entrypoint
 * Preserves the exact boot sequence of the Strangler-Fig modular shell
 * while bundling & content-hashing all core CSS and JS into domain chunks.
 */

// 1. Core & Institutional Stylesheets (bundled & minified into hashed CSS)
import "../styles.css";
import "../theme-institutional.css";
import "./styles/responsive-shell.css";

// 2. Deterministic Scoring & Multi-Language Core
import "./core/score-engine";
import "./core/i18n-base";
import "../i18n-eu.js";
import "../i18n-me.js";
import "./core/formatters";
import "./core/loader";
import "./core/funnel-telemetry";
import "./core/sim-engine";
import "./core/route-share";
import "./core/tactical-chrome";
import "./core/app-shell";
import "./core/app-events";

// 3. Domain & Readiness Data Catalogs
import "./data/readiness-catalog";
import "./data/domain-presets";

// 4. Modular Feature Workspaces
import "./features/reports";
import "./features/ai-analyst";
import "./features/market-tape";
import "./features/war-markets";
import "./features/readiness-planner";
import "./features/survival-prep";
import "./features/simulator";
import "./features/signals";
import "./core/live-score";
import "./core/live-telemetry";
import "./features/overview-hero";
import "./features/overview-theaters";
import "./features/comm-bridge";
import "./features/civilian-brief";
import "./features/pro-waitlist";

// 5. Offline Tactical Ops, Main Orchestrator & Service Worker Registration
import "./core/tactical-ops";
import "./app";
import "../sw-register.js";
