import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = process.cwd();

const LAZY_MODULES = [
  "shelters.js",
  "map.js",
  "market-dossier.js",
  "wargame.js",
  "arsenal.js",
  "community.js",
];

function createStubElement(id = "") {
  const classes = new Set();
  const attrs = new Map();
  const listeners = new Map();
  const el = {
    id,
    tagName: "DIV",
    value: "",
    textContent: "",
    innerHTML: "",
    style: {},
    dataset: {},
    open: false,
    classList: {
      add: (...cs) => cs.forEach((c) => classes.add(c)),
      remove: (...cs) => cs.forEach((c) => classes.delete(c)),
      toggle: (c, force) => {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c);
          else classes.add(c);
        } else if (force) classes.add(c);
        else classes.delete(c);
        return classes.has(c);
      },
      contains: (c) => classes.has(c),
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    removeAttribute: (k) => attrs.delete(k),
    addEventListener: (ev, fn) => listeners.set(ev, fn),
    removeEventListener: (ev) => listeners.delete(ev),
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    scrollIntoView: () => {},
    showModal: () => {
      el.open = true;
    },
    close: () => {
      el.open = false;
    },
    focus: () => {},
    click: () => listeners.get("click")?.({ preventDefault() {}, stopPropagation() {}, currentTarget: el }),
  };
  return el;
}

function bootLazyScript(relPath, { nodes = {}, extraWindow = {}, extraDoc = {} } = {}) {
  const code = fs.readFileSync(path.join(ROOT, relPath), "utf8");
  const storageMap = new Map();
  const localStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
  };

  const win = {
    location: { origin: "https://where-is-ww3.vercel.app", pathname: "/", search: "", href: "https://where-is-ww3.vercel.app/" },
    history: { pushState: () => {}, replaceState: () => {} },
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    scrollTo: () => {},
    matchMedia: () => ({ matches: false, addEventListener: () => {} }),
    WW3App: {
      getLang: () => "en",
      getData: () => ({ overall: { score: 42 }, market_tape: [], theaters: [], signals: [] }),
      showToast: () => {},
      switchTab: () => {},
    },
    ...extraWindow,
  };

  const doc = {
    readyState: "complete",
    documentElement: { lang: "en", getAttribute: () => "dark", setAttribute: () => {} },
    body: createStubElement("body"),
    getElementById: (id) => nodes[id] || null,
    querySelector: (sel) => nodes[sel] || null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {},
    createElement: (tag) => {
      const n = createStubElement("");
      n.tagName = String(tag || "div").toUpperCase();
      return n;
    },
    ...extraDoc,
  };

  const ctx = {
    window: win,
    self: win,
    document: doc,
    localStorage,
    navigator: { onLine: true, language: "en-US", clipboard: { writeText: async () => {} } },
    fetch: async () => ({ ok: false, status: 503, json: async () => ({}), text: async () => "" }),
    CustomEvent: function CustomEvent(type, init) {
      this.type = type;
      this.detail = init?.detail;
    },
    URL,
    URLSearchParams,
    Intl,
    console,
    Date,
    Math,
    JSON,
    Set,
    Map,
    Array,
    Object,
    Number,
    String,
    Boolean,
    RegExp,
    Promise,
    encodeURIComponent,
    decodeURIComponent,
    setTimeout: win.setTimeout,
    clearTimeout: win.clearTimeout,
    setInterval: win.setInterval,
    clearInterval: win.clearInterval,
  };
  ctx.window = win;
  vm.runInNewContext(code, ctx, { filename: relPath });
  return { win, doc, localStorage };
}

test("lazy modules CSP & XSS audit: zero inline event handlers and protocol-guarded dynamic hrefs", () => {
  const inlineHandlerRe = /\son(?:click|change|input|submit|keydown|keyup|load|error|mouseover|focus)\s*=/i;

  for (const rel of LAZY_MODULES) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.equal(inlineHandlerRe.test(src), false, `${rel} must not contain inline event handlers`);

    // Inspect every dynamic href="${...}" occurrence
    const lines = src.split("\n");
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (!/href="\$\{/.test(line)) continue;
      // Allow static https:// prefix or nearby ^https?:// guard or known safe variable names
      const isStaticHttps = /href="https:\/\//.test(line);
      const windowSlice = lines.slice(Math.max(0, i - 8), i + 1).join("\n");
      const hasProtocolGuard = /\^https\?:\\\/\\\//.test(windowSlice);
      const usesSafeUrlHelper = /safeUrl\(/.test(line) && /function\s+safeUrl\s*\([^)]*\)\s*\{[^}]*\^https\?:\\\/\\\//.test(src);
      const isSafeOfficialPortal = rel === "shelters.js" && /href="\$\{escapeHtml\(p\.url\)\}"/.test(line);
      assert.ok(
        isStaticHttps || hasProtocolGuard || usesSafeUrlHelper || isSafeOfficialPortal,
        `${rel}:${i + 1} has an unguarded dynamic href: ${line.trim()}`
      );
    }
  }
});

test("wargame.js: boots cleanly, exposes WW3Wargame API, and toggles sim mode", () => {
  const { win, localStorage } = bootLazyScript("wargame.js");
  assert.ok(win.WW3Wargame, "window.WW3Wargame must attach");
  for (const fn of ["setMode", "startScenario", "render"]) {
    assert.equal(typeof win.WW3Wargame[fn], "function", `WW3Wargame.${fn} must be a function`);
  }
  win.WW3Wargame.setMode("calculator");
  assert.equal(localStorage.getItem("ww3-sim-mode"), "calculator");
  win.WW3Wargame.setMode("wargame");
  assert.equal(localStorage.getItem("ww3-sim-mode"), "wargame");
});

test("market-dossier.js: boots cleanly and exposes WW3MarketDossier API", () => {
  const { win } = bootLazyScript("market-dossier.js");
  assert.ok(win.WW3MarketDossier, "window.WW3MarketDossier must attach");
  assert.equal(typeof win.WW3MarketDossier.open, "function");
  assert.equal(typeof win.WW3MarketDossier.close, "function");
  assert.doesNotThrow(() => win.WW3MarketDossier.close());
});

test("arsenal.js: boots cleanly and exposes WW3Arsenal API", () => {
  const { win } = bootLazyScript("arsenal.js");
  assert.ok(win.WW3Arsenal, "window.WW3Arsenal must attach");
  for (const fn of ["mount", "openWeapon", "onLangChange"]) {
    assert.equal(typeof win.WW3Arsenal[fn], "function", `WW3Arsenal.${fn} must be a function`);
  }
  assert.doesNotThrow(() => win.WW3Arsenal.onLangChange());
});

test("map.js: boots cleanly, exposes WW3Map API, and matches weapon keywords", () => {
  const tabMap = createStubElement("tab-map");
  tabMap.classList.add("is-hidden");
  const { win } = bootLazyScript("map.js", { nodes: { "tab-map": tabMap } });
  assert.ok(win.WW3Map, "window.WW3Map must attach");
  for (const fn of [
    "focusZone",
    "zoomToRegion",
    "applyWeaponPreset",
    "matchWeaponsInText",
    "openWeaponFromIntel",
    "focusWeaponRange",
    "openWeaponDossierModal",
    "syncWargameTurn",
    "clearWargameSync",
  ]) {
    assert.equal(typeof win.WW3Map[fn], "function", `WW3Map.${fn} must be a function`);
  }
  const matched = win.WW3Map.matchWeaponsInText("ATACMS and Shahed-136 strike near port");
  assert.ok(Array.isArray(matched), "matchWeaponsInText must return an array");
});

test("shelters.js: boots cleanly with prep panes and exposes window.setPrepSubtab", () => {
  const kitPane = createStubElement("prep-pane-kit");
  const shelterPane = createStubElement("prep-pane-shelter");
  const locateBtn = createStubElement("btn-shelter-locate");
  const kitBtn = createStubElement("btn-prep-kit");
  kitBtn.dataset.prepView = "kit";
  const shelterBtn = createStubElement("btn-prep-shelter");
  shelterBtn.dataset.prepView = "shelter";

  const { win } = bootLazyScript("shelters.js", {
    nodes: {
      "btn-shelter-locate": locateBtn,
      "prep-pane-kit": kitPane,
      "prep-pane-shelter": shelterPane,
    },
    extraDoc: {
      querySelectorAll: (sel) => (sel === "[data-prep-view]" ? [kitBtn, shelterBtn] : []),
    },
  });
  assert.equal(typeof win.setPrepSubtab, "function", "window.setPrepSubtab must attach");
  win.setPrepSubtab("shelter");
  assert.equal(kitPane.classList.contains("is-hidden"), true);
  assert.equal(shelterPane.classList.contains("is-hidden"), false);
  win.setPrepSubtab("kit");
  assert.equal(kitPane.classList.contains("is-hidden"), false);
  assert.equal(shelterPane.classList.contains("is-hidden"), true);
});

test("community.js: preserves ESM exports, WW3Auth/WW3Community contracts, and URL guards", () => {
  const src = fs.readFileSync(path.join(ROOT, "community.js"), "utf8");
  assert.match(src, /export async function submitPanicVote\s*\(/);
  assert.match(src, /window\.WW3Auth\s*=\s*\{[\s\S]*getSession[\s\S]*recordWargameRun[\s\S]*\}/);
  assert.match(src, /window\.WW3Community\s*=\s*\{[\s\S]*openQuickDiscuss[\s\S]*submitProWaitlist[\s\S]*openReadinessShare[\s\S]*\}/);
  assert.ok((src.match(/\^https\?:\\\/\\\//g) || []).length >= 3, "community.js must guard external hrefs with ^https?://");
});
