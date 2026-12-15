/**
 * WHERE IS WW3? — Canonical Vite + TypeScript Entrypoint
 * Preserves the exact boot sequence of the Strangler-Fig modular shell
 * while bundling & content-hashing all core CSS and JS into domain chunks.
 */

// 1. Core & Institutional Stylesheets (bundled & minified into hashed CSS)
import "../styles.css";
import "../theme-institutional.css";

// 2. Deterministic Scoring & Multi-Language Core
import "../score-engine.js";
import "./core/i18n-base.js";
import "../i18n-eu.js";
import "../i18n-me.js";
import "./core/formatters";
import "./core/loader";
import "./core/funnel-telemetry";

// 3. Domain & Readiness Data Catalogs
import "./data/readiness-catalog.js";
import "./data/domain-presets.js";

// 4. Modular Feature Workspaces
import "./features/reports";
import "./features/ai-analyst";
import "./features/war-markets.js";
import "./features/readiness-planner";
import "./features/survival-prep.js";
import "./features/simulator";
import "./features/signals.js";
import "./core/live-telemetry";
import "./features/overview-hero.js";
import "./features/civilian-brief";
import "./features/pro-waitlist";

// 5. Offline Tactical Ops, Main Orchestrator & Service Worker Registration
import "../tactical-ops.js";
import "../app.js";
import "../sw-register.js";
