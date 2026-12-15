import { defineConfig, type Plugin } from "vite";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = process.cwd();

const STATIC_DIRS = ["data", "icons", "assets"];
const STATIC_FILES = [
  "manifest.json",
  "robots.txt",
  "sitemap.xml",
  "sw-register.js",
  "map.js",
  "shelters.js",
  "market-dossier.js",
  "wargame.js",
  "community.js",
  "arsenal.js",
];

function copyDirMerge(srcDir: string, destDir: string): void {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (entry.name === ".DS_Store") continue;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyDirMerge(srcPath, destPath);
    } else if (!fs.existsSync(destPath)) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function ww3StaticAndSwPlugin(): Plugin {
  return {
    name: "ww3-static-and-sw",
    apply: "build",
    closeBundle() {
      const distDir = path.join(ROOT, "dist");
      if (!fs.existsSync(distDir)) return;

      // 1. Copy runtime static directories (merging into dist/assets without clobbering Vite chunks)
      for (const dir of STATIC_DIRS) {
        copyDirMerge(path.join(ROOT, dir), path.join(distDir, dir));
      }

      // 2. Copy root static assets & lazy-loaded feature scripts referenced by src/core/loader.ts
      for (const file of STATIC_FILES) {
        const src = path.join(ROOT, file);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, path.join(distDir, file));
        }
      }

      // 3. Extract ALL Vite-generated hashed JS/CSS bundle paths (entry + modulepreload chunks) from dist/index.html
      const distHtmlPath = path.join(distDir, "index.html");
      const distHtml = fs.existsSync(distHtmlPath) ? fs.readFileSync(distHtmlPath, "utf8") : "";
      const bundledAssets = new Set<string>();
      for (const match of distHtml.matchAll(/(?:src|href)=["'](\.?\/assets\/[^"']+\.(?:js|css))["']/g)) {
        const normalized = match[1].startsWith("./") ? match[1].slice(1) : match[1];
        bundledAssets.add(normalized);
      }

      // 4. Compute deterministic 8-char build hash from index.html, hashed bundles & sw.js logic
      const swSrcPath = path.join(ROOT, "sw.js");
      const swRaw = fs.existsSync(swSrcPath) ? fs.readFileSync(swSrcPath, "utf8") : "";
      const hashInput = Array.from(bundledAssets).sort().join("|") + "|" + distHtml.length + "|" + swRaw.length;
      const buildHash = crypto.createHash("sha256").update(hashInput).digest("hex").slice(0, 8);

      // 5. Generate dist/sw.js with auto-versioned CACHE_NAME and real hashed shell assets
      if (swRaw) {
        const shellAssets = [
          "/",
          "/index.html",
          ...Array.from(bundledAssets).sort(),
          "/manifest.json",
          "/icons/icon-192.png",
          "/icons/icon-512.png",
          "/data/tension.json",
          "/data/supplies.json",
          "/data/supply_media.json",
          "/data/scoring_rubric.json",
        ];

        const updatedSw = swRaw
          .replace(/const CACHE_NAME\s*=\s*["'][^"']+["'];/, `const CACHE_NAME = "ww3-shell-${buildHash}";`)
          .replace(
            /const SHELL_ASSETS\s*=\s*\[[\s\S]*?\];/,
            `const SHELL_ASSETS = [\n${shellAssets.map((a) => `  "${a}",`).join("\n")}\n];`
          );

        fs.writeFileSync(path.join(distDir, "sw.js"), updatedSw, "utf8");
      }
    },
  };
}

export default defineConfig({
  base: "/",
  oxc: {
    jsx: {
      runtime: "automatic",
      importSource: "preact",
    },
  },
  build: {
    outDir: "dist",
    assetsDir: "assets",
    sourcemap: false,
    target: "es2022",
    cssMinify: true,
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: "islands",
              test: /(?:node_modules\/preact|src\/islands\/)/,
            },
            {
              name: "i18n",
              test: /(?:src\/core\/i18n-base\.(?:js|ts)|i18n-eu\.js|i18n-me\.js)$/,
            },
            {
              name: "data-catalogs",
              test: /src\/data\/.*\.(?:js|ts)$/,
            },
            {
              name: "features",
              test: /src\/features\/.*\.(?:js|ts)$/,
            },
          ],
        },
      },
    },
  },
  plugins: [ww3StaticAndSwPlugin()],
});
