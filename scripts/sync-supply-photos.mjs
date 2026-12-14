#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const MEDIA_PATH = path.join(ROOT, "data", "supply_media.json");
const WEAPONS_PATH = path.join(ROOT, "data", "supplies.json");
const OUT_DIR = path.join(ROOT, "assets", "supplies");
const REVIEW_PATH = path.join(ROOT, "scripts", "review-supply-photos.html");
const UA = "WhereIsWW3-PhotoSync/2.0 (https://where-is-ww3.vercel.app)";

fs.mkdirSync(OUT_DIR, { recursive: true });

const hasCwebp = (() => {
  try {
    execFileSync("which", ["cwebp"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

const media = JSON.parse(fs.readFileSync(MEDIA_PATH, "utf8"));
const suppliesData = JSON.parse(fs.readFileSync(WEAPONS_PATH, "utf8"));
const weaponNameMap = new Map((suppliesData.items || []).map((it) => [it.id, it.name_ko || it.name || it.id]));
const variantSet = new Set(media.variant_ids || []);
const items = media.items && typeof media.items === "object" ? { ...media.items } : {};

const stripHtml = (s) =>
  String(s || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url) {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
  if (!res.ok) return null;
  return res.json();
}

async function resolveWikiPhoto(slug) {
  const summary = await fetchJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(slug)}`);
  const rawImg = summary?.originalimage?.source || summary?.thumbnail?.source || "";
  if (!rawImg || !rawImg.startsWith("https://upload.wikimedia.org/")) return null;
  if (/\.(svg|gif|ogg|ogv|webm)(\?|$)/i.test(rawImg)) return null;

  // 640px 썸네일 우선 URL 시도, 실패 시 원본 사용
  const thumbUrl = summary?.thumbnail?.source && !/\.svg/i.test(summary.thumbnail.source)
    ? summary.thumbnail.source.replace(/\/\d+px-/, "/800px-")
    : rawImg;

  // Wikimedia Commons 저작자·라이선스 메타 조회
  let credit = "Wikimedia Commons";
  let license = "Public Domain / CC";
  let sourceUrl = summary?.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${slug}`;

  try {
    const fileMatch = decodeURIComponent(rawImg).match(/\/([^/]+\.(?:jpg|jpeg|png|webp))$/i);
    if (fileMatch) {
      const fileName = `File:${fileMatch[1].replace(/^\d+px-/, "")}`;
      const cm = await fetchJson(
        `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(fileName)}&prop=imageinfo&iiprop=extmetadata|url&format=json`
      );
      const page = Object.values(cm?.query?.pages || {})[0];
      const info = page?.imageinfo?.[0];
      const meta = info?.extmetadata || {};
      const artist = stripHtml(meta.Artist?.value || meta.Credit?.value || "");
      const lic = stripHtml(meta.LicenseShortName?.value || "");
      if (artist) credit = artist.slice(0, 64);
      if (lic) license = lic.slice(0, 32);
      if (info?.descriptionurl) sourceUrl = info.descriptionurl;
    }
  } catch {}

  return { downloadUrl: thumbUrl, fallbackUrl: rawImg, credit, license, sourceUrl };
}

async function downloadBuffer(url) {
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) return null;
  const ct = res.headers.get("content-type") || "";
  if (!ct.startsWith("image/") || ct.includes("svg")) return null;
  return Buffer.from(await res.arrayBuffer());
}

function optimizeImage(tmpPath, id) {
  if (hasCwebp) {
    const outPath = path.join(OUT_DIR, `${id}.webp`);
    execFileSync("cwebp", ["-q", "82", "-resize", "640", "0", tmpPath, "-o", outPath], { stdio: "ignore" });
    return `./assets/supplies/${id}.webp`;
  }
  const outPath = path.join(OUT_DIR, `${id}.jpg`);
  execFileSync("/usr/bin/sips", ["-s", "format", "jpeg", "-s", "formatOptions", "80", "-Z", "640", tmpPath, "--out", outPath], { stdio: "ignore" });
  return `./assets/supplies/${id}.jpg`;
}

const entries = Object.entries(media.wiki_slugs || {});
let okCount = 0;
let failList = [];

console.log(`Syncing ${entries.length} survival gear photos (${hasCwebp ? "WebP via cwebp" : "JPEG via macOS sips"})...`);

for (const [id, slug] of entries) {
  try {
    let resolved = await resolveWikiPhoto(slug);
    if (!resolved && media.commons_queries?.[id]) {
      const q = media.commons_queries[id];
      const base = "https://commons.wikimedia.org/w/api.php";
      const sr = await fetchJson(`${base}?action=query&list=search&srnamespace=6&srlimit=6&srsearch=${encodeURIComponent(q)}&format=json`);
      for (const hit of sr?.query?.search || []) {
        const title = String(hit.title || "");
        if (!/\.(jpg|jpeg|png|webp)$/i.test(title)) continue;
        const cm = await fetchJson(`${base}?action=query&titles=${encodeURIComponent(title)}&prop=imageinfo&iiprop=extmetadata|url&iiurlwidth=800&format=json`);
        const info = Object.values(cm?.query?.pages || {})[0]?.imageinfo?.[0];
        const meta = info?.extmetadata || {};
        const dl = info?.thumburl || info?.url || "";
        if (dl) {
          resolved = {
            downloadUrl: dl,
            fallbackUrl: info?.url || dl,
            credit: stripHtml(meta.Artist?.value || meta.Credit?.value || "Wikimedia Commons").slice(0, 64) || "Wikimedia Commons",
            license: stripHtml(meta.LicenseShortName?.value || "Public Domain / CC").slice(0, 32) || "Public Domain / CC",
            sourceUrl: info?.descriptionurl || "https://commons.wikimedia.org/",
          };
          break;
        }
      }
    }
    if (!resolved) {
      failList.push({ id, slug, reason: "no raster photo" });
      continue;
    }
    let buf = await downloadBuffer(resolved.downloadUrl);
    if (!buf) buf = await downloadBuffer(resolved.fallbackUrl);
    if (!buf || buf.length < 2048) {
      failList.push({ id, slug, reason: "download failed" });
      continue;
    }
    const tmpPath = path.join(OUT_DIR, `_tmp_${id}`);
    fs.writeFileSync(tmpPath, buf);
    const localImg = optimizeImage(tmpPath, id);
    fs.unlinkSync(tmpPath);

    items[id] = {
      local_img: localImg,
      credit: resolved.credit,
      license: resolved.license,
      source_url: resolved.sourceUrl,
      is_variant: variantSet.has(id),
    };
    okCount++;
    process.stdout.write(`✓ ${id} (${okCount}/${entries.length})\n`);
  } catch (err) {
    failList.push({ id, slug, reason: err.message });
    process.stdout.write(`✗ ${id}: ${err.message}\n`);
  }
  await sleep(180);
}

media.items = items;
media.synced_at = new Date().toISOString();
fs.writeFileSync(MEDIA_PATH, JSON.stringify(media, null, 2) + "\n", "utf8");

// 1분 육안 검수용 HTML 생성
const cards = Object.entries(items)
  .map(([id, it]) => `
    <div class="card">
      <img src="../${it.local_img.replace(/^\.\//, "")}" alt="${id}" />
      <div class="meta">
        <strong>${weaponNameMap.get(id) || id}</strong>
        <code>${id}${it.is_variant ? " (참고 계열)" : ""}</code>
        <small>${it.credit} · ${it.license}</small>
      </div>
    </div>
  `)
  .join("");

fs.writeFileSync(
  REVIEW_PATH,
  `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>Supply Photo QA (${okCount})</title>
  <style>body{background:#0b1220;color:#e2e8f0;font-family:system-ui;padding:20px}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:14px}
  .card{background:#111827;border:1px solid #1f2937;border-radius:10px;overflow:hidden}
  img{width:100%;height:150px;object-fit:cover;display:block;background:#0f172a}
  .meta{padding:10px;display:flex;flex-direction:column;gap:4px;font-size:12px}
  code{color:#38bdf8}small{color:#94a3b8}</style></head>
  <body><h2>생존 장비 실사 사진 검수 (${okCount} / ${entries.length}종)</h2><div class="grid">${cards}</div></body></html>`,
  "utf8"
);

console.log(`\nDone: ${okCount} saved, ${failList.length} skipped.`);
if (failList.length) console.log("Skipped:", failList);
console.log("Review page: scripts/review-supply-photos.html");
