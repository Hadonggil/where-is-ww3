/**
 * WHERE IS WW3? — Phase 4 Production E2E Smoke, CSP/PWA Integrity & Performance Budget Suite
 * Verifies the built `dist/` bundle against `vercel.json` rewrites, strict CSP, offline PWA, and gzip budgets.
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, "dist");
const HAS_DIST = fs.existsSync(DIST_DIR) && fs.existsSync(path.join(DIST_DIR, "index.html"));

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

function resolveDistRequest(rewrites, reqPath) {
  const rewriteMap = new Map(rewrites.map((r) => [r.source, r.destination]));
  const rawPath = String(reqPath || "/").split("?")[0];
  let pathname = decodeURIComponent(rawPath);
  if (pathname === "/" || rewriteMap.has(pathname)) {
    pathname = rewriteMap.get(pathname) || "/index.html";
  }
  const filePath = path.join(DIST_DIR, pathname.replace(/^\/+/, ""));
  if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    return { status: 404, contentType: "text/plain", bytes: 0 };
  }
  const ext = path.extname(filePath).toLowerCase();
  const stat = fs.statSync(filePath);
  return {
    status: 200,
    contentType: MIME_TYPES[ext] || "application/octet-stream",
    bytes: stat.size,
  };
}

test("Phase 4 E2E Route & Asset Smoke: all Vercel SPA routes, SW precache assets, and HTML bundle refs resolve cleanly", { skip: !HAS_DIST }, () => {
  const vercelCfg = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
  const rewrites = vercelCfg.rewrites || [];

  // 1. Root & every SPA rewrite route
  const htmlRoutes = ["/", ...rewrites.map((r) => r.source)];
  for (const route of htmlRoutes) {
    const res = resolveDistRequest(rewrites, route);
    assert.equal(res.status, 200, `SPA route ${route} must resolve to HTTP 200`);
    assert.match(res.contentType, /text\/html/, `SPA route ${route} must serve HTML`);
    assert.ok(res.bytes > 0, `SPA route ${route} must serve non-empty HTML`);
  }

  // 2. Every local asset referenced by dist/index.html must be root-absolute and exist
  const distHtml = fs.readFileSync(path.join(DIST_DIR, "index.html"), "utf8");
  const localRefs = new Set();
  for (const m of distHtml.matchAll(/(?:src|href)=["'](\/[^"']+)["']/gi)) {
    localRefs.add(m[1]);
  }
  assert.ok(localRefs.size >= 6, "dist/index.html must reference root-absolute /assets/* bundles");
  for (const ref of localRefs) {
    const res = resolveDistRequest(rewrites, ref);
    assert.equal(res.status, 200, `HTML asset ${ref} must resolve to HTTP 200`);
    assert.ok(res.bytes > 0, `HTML asset ${ref} must be non-empty`);
  }

  // 3. Every single entry in dist/sw.js SHELL_ASSETS must resolve cleanly (zero broken offline precache)
  const distSw = fs.readFileSync(path.join(DIST_DIR, "sw.js"), "utf8");
  const swAssets = [...distSw.matchAll(/^\s*"(\/[^"]*)"/gm)].map((m) => m[1]);
  assert.ok(swAssets.length >= 12, "dist/sw.js SHELL_ASSETS must include core shell & data files");
  for (const asset of swAssets) {
    const res = resolveDistRequest(rewrites, asset);
    assert.equal(res.status, 200, `SW precache asset ${asset} must resolve to HTTP 200`);
    assert.ok(res.bytes > 0, `SW precache asset ${asset} must be non-empty`);
  }

  // 4. Lazy-loaded runtime modules & PWA metadata
  for (const runtimePath of [
    "/sw.js",
    "/sw-register.js",
    "/manifest.json",
    "/robots.txt",
    "/sitemap.xml",
    "/map.js",
    "/shelters.js",
    "/market-dossier.js",
    "/wargame.js",
    "/community.js",
    "/arsenal.js",
  ]) {
    const res = resolveDistRequest(rewrites, runtimePath);
    assert.equal(res.status, 200, `Runtime asset ${runtimePath} must resolve to HTTP 200`);
    assert.ok(res.bytes > 0, `Runtime asset ${runtimePath} must be non-empty`);
  }
});

test("Phase 4 Security & CSP Audit: zero executable inline scripts/handlers and strict Vercel headers", { skip: !HAS_DIST }, () => {
  const vercelCfg = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
  const rootHeaders = vercelCfg.headers?.find((h) => h.source === "/(.*)")?.headers || [];
  const headerMap = new Map(rootHeaders.map((h) => [h.key.toLowerCase(), h.value]));

  for (const required of [
    "content-security-policy",
    "x-content-type-options",
    "x-frame-options",
    "strict-transport-security",
    "referrer-policy",
    "permissions-policy",
  ]) {
    assert.ok(headerMap.has(required), `vercel.json must define security header: ${required}`);
  }
  const csp = headerMap.get("content-security-policy") || "";
  assert.match(csp, /script-src 'self'/, "CSP must restrict script-src to 'self'");
  assert.doesNotMatch(csp, /script-src[^;]*'unsafe-inline'/, "CSP script-src must NOT allow 'unsafe-inline'");

  // Verify HTML shell & SW scripts enforce no-cache so deployments never serve stale hashed chunk refs
  for (const noCacheSource of ["/", "/index.html", "/sw.js", "/sw-register.js"]) {
    const rule = vercelCfg.headers?.find((h) => h.source === noCacheSource);
    const cc = rule?.headers?.find((h) => h.key.toLowerCase() === "cache-control")?.value || "";
    assert.match(cc, /no-cache/i, `vercel.json must set Cache-Control no-cache on ${noCacheSource}`);
  }

  const distHtml = fs.readFileSync(path.join(DIST_DIR, "index.html"), "utf8");
  const inlineScripts = [...distHtml.matchAll(/<script\b(?![^>]*\bsrc=)([^>]*)>[\s\S]*?<\/script>/gi)];
  for (const m of inlineScripts) {
    assert.match(
      m[1],
      /type=["']application\/ld\+json["']/i,
      `Only JSON-LD inline script is allowed under strict CSP; found: <script ${m[1].trim()}>`
    );
  }
  const inlineHandlers = [...distHtml.matchAll(/\son[a-z]+\s*=\s*["']/gi)];
  assert.equal(inlineHandlers.length, 0, "dist/index.html must have zero inline on*= event handlers");

  // Verify manifest.json validity and icon presence
  const manifest = JSON.parse(fs.readFileSync(path.join(DIST_DIR, "manifest.json"), "utf8"));
  assert.ok(manifest.name && manifest.start_url && manifest.display, "manifest.json must include name, start_url, display");
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 2, "manifest.json must declare at least 2 icons");
  for (const icon of manifest.icons) {
    const rel = String(icon.src || "").replace(/^\.?\/+/, "");
    assert.ok(fs.existsSync(path.join(DIST_DIR, rel)), `Manifest icon must exist in dist/: ${rel}`);
  }
});

test("Phase 4 Performance & Bundle Budget: gzipped shell chunks stay within production ceilings", { skip: !HAS_DIST }, () => {
  const assetsDir = path.join(DIST_DIR, "assets");
  const files = fs.readdirSync(assetsDir);

  const gzipKb = (filePath) => zlib.gzipSync(fs.readFileSync(filePath)).byteLength / 1024;

  const htmlGzip = gzipKb(path.join(DIST_DIR, "index.html"));
  assert.ok(htmlGzip <= 35, `dist/index.html gzip (${htmlGzip.toFixed(2)} KB) exceeded 35 KB ceiling`);

  const cssFile = files.find((f) => /^index-[A-Za-z0-9_-]+\.css$/.test(f));
  assert.ok(cssFile, "Must produce hashed index CSS bundle");
  const cssGzip = gzipKb(path.join(assetsDir, cssFile));
  assert.ok(cssGzip <= 75, `CSS bundle gzip (${cssGzip.toFixed(2)} KB) exceeded 75 KB ceiling`);

  const chunkBudgets = {
    index: 70,
    features: 85,
    islands: 35,
    i18n: 25,
    "data-catalogs": 20,
  };

  let totalJsGzip = 0;
  for (const [prefix, maxKb] of Object.entries(chunkBudgets)) {
    const jsFile = files.find((f) => new RegExp(`^${prefix}-[A-Za-z0-9_-]+\\.js$`).test(f));
    assert.ok(jsFile, `Must produce hashed JS chunk: ${prefix}`);
    const kb = gzipKb(path.join(assetsDir, jsFile));
    totalJsGzip += kb;
    assert.ok(kb <= maxKb, `JS chunk ${prefix} gzip (${kb.toFixed(2)} KB) exceeded ${maxKb} KB ceiling`);
  }

  assert.ok(totalJsGzip <= 200, `Total initial JS gzip (${totalJsGzip.toFixed(2)} KB) exceeded 200 KB ceiling`);
});
