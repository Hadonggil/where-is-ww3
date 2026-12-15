(() => {
  const MAP_DATA_URL = "./data/military_power.json";
  const WEAPONS_DATA_URL = "./data/weapons_range.json";
  const MAX_ACTIVE_WEAPONS = 4;
  const searchTimers = { mil: 0, rank: 0, weapon: 0 };

  const mapState = {
    milData: null,
    weaponsData: null,
    leafletMap: null,
    tileLayer: null,
    refTileLayer: null,
    zonesLayer: null,
    maritimeLayer: null,
    allianceLayer: null,
    intelLayer: null,
    militaryLayer: null,
    orbatLayer: null,
    navalLayer: null,
    seismicLayer: null,
    liveRadarLayer: null,
    weaponRangeLayer: null,
    chokepointMarkers: new Map(),
    layersVisible: { liveRadar: true, zones: true, intel: true, seismic: false, military: false, orbat: false, maritime: true, alliances: false, naval: false, weaponRange: false },
    layerDirty: { liveRadar: true, zones: true, intel: true, seismic: true, military: true, orbat: true, maritime: true, alliances: true, naval: true, weaponRange: true },
    lastLodBand: null,
    activeWeaponIds: [],
    weaponCountryFilter: "ALL",
    weaponCategoryFilter: "ALL",
    weaponSearch: "",
    activePresetId: null,
    customOrigins: {},
    relocatingWeaponId: null,
    isMapExpanded: false,
    returnContext: null,
    salvoCount: 10,
    osintContext: null,
    wargameContext: null,
    showDualRings: true,
    focusRegion: "global",
    dossierMode: "intel",
    selectedZoneId: "middle_east",
    selectedHotspot: null,
    selectedAsset: null,
    selectedSeismic: null,
    selectedAircraft: null,
    selectedCountryId: "KOR",
    compareCountryId: "PRK",
    selectedUnitId: null,
    milSearch: "",
    milBlocFilter: "ALL",
    rankSort: "rank",
    rankFilter: "ALL",
    rankSearch: "",
    vsMode: false,
    initialized: false,
  };

  const el = (id) => document.getElementById(id);

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getLang() {
    return window.WW3App?.getLang?.() || "en";
  }

  function getTheme() {
    return window.WW3App?.getTheme?.() || "dark";
  }

  function getAppData() {
    return window.WW3App?.getData?.() || null;
  }

  function tileUrlsForTheme(theme) {
    const isLight = theme === "light";
    return {
      base: isLight
        ? "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}"
        : "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      ref: isLight
        ? "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
        : "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
    };
  }

  function setDossierMode(mode) {
    mapState.dossierMode = mode === "military" ? "military" : "intel";
    document.querySelectorAll("[data-dossier-mode]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.dossierMode === mapState.dossierMode);
    });
    el("dossier-panel-intel")?.classList.toggle("is-hidden", mapState.dossierMode !== "intel");
    el("dossier-panel-military")?.classList.toggle("is-hidden", mapState.dossierMode !== "military");
  }

  function matchesKeyword(haystack, keyword) {
    const kw = String(keyword || "").trim().toLowerCase();
    if (!kw) return false;
    if (/[^\x00-\x7f]/.test(kw)) {
      return haystack.includes(kw);
    }
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const prefix = /^[a-z0-9]/.test(kw) ? "\\b" : "";
    const suffix = /[a-z0-9]$/.test(kw) ? "\\b" : "";
    return new RegExp(`${prefix}${escaped}${suffix}`, "i").test(haystack);
  }

  function geotagSignals(appData, milData) {
    const signals = appData?.signals || [];
    const rules = milData?.hotspot_coords || [];
    const zoneByCode = new Map((milData?.flashpoint_zones || []).map((z) => [z.theater_code, z]));
    const clusters = new Map();

    for (const sig of signals) {
      const hay = `${sig.title || ""} ${sig.summary || ""}`.toLowerCase();
      let matchedRule = null;
      for (const r of rules) {
        if ((r.keywords || []).some((kw) => matchesKeyword(hay, kw))) {
          matchedRule = r;
          break;
        }
      }
      if (!matchedRule) {
        const z = zoneByCode.get(sig.theater);
        matchedRule = z
          ? { lat: z.lat, lng: z.lng, place: z.name, place_ko: z.name_ko, theater: z.theater_code }
          : { lat: 36.0, lng: 14.0, place: "Global Monitor", place_ko: "글로벌 광역", theater: "GLOBAL" };
      }

      const key = `${matchedRule.lat.toFixed(2)},${matchedRule.lng.toFixed(2)}`;
      if (!clusters.has(key)) {
        clusters.set(key, {
          key,
          lat: matchedRule.lat,
          lng: matchedRule.lng,
          place: matchedRule.place,
          place_ko: matchedRule.place_ko,
          theater: matchedRule.theater,
          signals: [],
          hasHigh: false,
        });
      }
      const bucket = clusters.get(key);
      bucket.signals.push(sig);
      if (sig.impact === "HIGH") bucket.hasHigh = true;
    }

    return Array.from(clusters.values());
  }

  function updateCoordHud(latlng) {
    const hudText = el("map-coord-text");
    if (!hudText || !latlng) return;
    const lat = Number(latlng.lat);
    let lng = Number(latlng.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    lng = ((((lng + 180) % 360) + 360) % 360) - 180;
    const latDir = lat >= 0 ? "N" : "S";
    const lngDir = lng >= 0 ? "E" : "W";
    const latStr = Math.abs(lat).toFixed(4).padStart(7, "0");
    const lngStr = Math.abs(lng).toFixed(4).padStart(8, "0");
    const zoom = mapState.leafletMap ? String(mapState.leafletMap.getZoom()).padStart(2, "0") : "02";
    hudText.textContent = `LAT ${latStr}°${latDir} · LON ${lngStr}°${lngDir} · Z${zoom}`;
  }

  function ensureLeafletMap() {
    const canvas = el("world-map-canvas");
    if (!canvas) return;
    if (typeof window.L === "undefined") {
      renderSvgFallbackMap();
      return;
    }

    if (!mapState.leafletMap) {
      const L = window.L;
      const map = L.map(canvas, {
        center: [28, 22],
        zoom: 2,
        minZoom: 2,
        maxZoom: 7,
        maxBounds: [[-82, -210], [82, 210]],
        maxBoundsViscosity: 0.85,
        worldCopyJump: true,
        zoomControl: true,
      });

      const urls = tileUrlsForTheme(getTheme());
      mapState.tileLayer = L.tileLayer(urls.base, {
        attribution: "Tiles &copy; Esri",
        maxZoom: 16,
      }).addTo(map);
      mapState.refTileLayer = L.tileLayer(urls.ref, {
        maxZoom: 16,
        opacity: 0.9,
      }).addTo(map);

      mapState.zonesLayer = L.layerGroup();
      mapState.maritimeLayer = L.layerGroup();
      mapState.allianceLayer = L.layerGroup();
      mapState.intelLayer = L.layerGroup();
      mapState.militaryLayer = L.layerGroup();
      mapState.orbatLayer = L.layerGroup();
      mapState.navalLayer = L.layerGroup();
      mapState.seismicLayer = L.layerGroup();
      mapState.liveRadarLayer = L.layerGroup();
      mapState.weaponRangeLayer = L.layerGroup();
      mapState.leafletMap = map;
      for (const key of Object.keys(mapState.layersVisible)) {
        if (mapState.layersVisible[key]) {
          const grp = getLayerGroup(key);
          if (grp) grp.addTo(map);
        }
      }

      const getLodBand = (z) => (z <= 3 ? "low" : z === 4 ? "mid" : "high");
      const syncZoomClass = () => {
        const z = map.getZoom();
        canvas.classList.toggle("is-zoom-low", z <= 3);
        canvas.classList.toggle("is-zoom-mid", z === 4);
        canvas.classList.toggle("is-zoom-high", z >= 5);
        return getLodBand(z);
      };
      mapState.lastLodBand = syncZoomClass();
      updateCoordHud(map.getCenter());
      map.on("mousemove", (ev) => updateCoordHud(ev.latlng));
      map.on("mouseout", () => updateCoordHud(map.getCenter()));
      map.on("moveend", () => updateCoordHud(map.getCenter()));
      map.on("zoomend", () => {
        const nextBand = syncZoomClass();
        updateCoordHud(map.getCenter());
        if (nextBand !== mapState.lastLodBand) {
          mapState.lastLodBand = nextBand;
          for (const lodKey of ["intel", "seismic", "naval", "orbat"]) {
            mapState.layerDirty[lodKey] = true;
            if (mapState.layersVisible[lodKey]) {
              syncSingleLayer(lodKey, { force: true });
            }
          }
        }
      });
      map.on("click", (ev) => {
        if (!mapState.relocatingWeaponId) return;
        const wid = mapState.relocatingWeaponId;
        mapState.customOrigins[wid] = {
          lat: Number(ev.latlng.lat.toFixed(4)),
          lng: Number(ev.latlng.lng.toFixed(4)),
        };
        mapState.relocatingWeaponId = null;
        canvas.classList.remove("is-relocating");
        renderRelocateHud();
        renderWeaponRangeLayer();
        renderWeaponRangePanel();
      });
      let resizeRaf = 0;
      const scheduleInvalidate = () => {
        if (resizeRaf) window.cancelAnimationFrame(resizeRaf);
        resizeRaf = window.requestAnimationFrame(() => {
          resizeRaf = 0;
          if (!mapState.leafletMap) return;
          const tab = el("tab-map");
          if (tab && tab.classList.contains("is-hidden")) return;
          mapState.leafletMap.invalidateSize({ animate: false });
        });
      };
      if (typeof window.ResizeObserver === "function" && !mapState.resizeObserver) {
        mapState.resizeObserver = new window.ResizeObserver(scheduleInvalidate);
        mapState.resizeObserver.observe(canvas);
      }
      if (!mapState.windowResizeBound) {
        mapState.windowResizeBound = true;
        window.addEventListener("resize", scheduleInvalidate, { passive: true });
      }
    } else {
      mapState.leafletMap.invalidateSize({ animate: false });
      updateCoordHud(mapState.leafletMap.getCenter());
    }
  }

  function updateTileTheme() {
    if (!mapState.leafletMap || !mapState.tileLayer) return;
    const urls = tileUrlsForTheme(getTheme());
    mapState.tileLayer.setUrl(urls.base);
    if (mapState.refTileLayer) mapState.refTileLayer.setUrl(urls.ref);
  }

  function zoomToRegion(regionId) {
    const isKo = getLang() === "ko";
    mapState.focusRegion = regionId;
    document.querySelectorAll("[data-map-focus]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.mapFocus === regionId);
    });

    if (regionId === "global") {
      mapState.selectedHotspot = null;
      mapState.selectedAsset = null;
      mapState.selectedSeismic = null;
      if (mapState.leafletMap) mapState.leafletMap.setView([28, 22], 2, { animate: true });
      const note = el("map-status-note");
      if (note) note.textContent = isKo ? "글로벌 전체 전구" : "Global Theater";
      renderIntelDossier();
      return;
    }

    const zone = (mapState.milData?.flashpoint_zones || []).find((z) => z.id === regionId);
    if (zone) {
      mapState.selectedZoneId = zone.id;
      mapState.selectedHotspot = null;
      mapState.selectedAsset = null;
      mapState.selectedSeismic = null;
      setDossierMode("intel");
      if (mapState.leafletMap) mapState.leafletMap.setView([zone.lat, zone.lng], zone.zoom || 5, { animate: true });
      const note = el("map-status-note");
      if (note) note.textContent = isKo && zone.name_ko ? zone.name_ko : zone.name;
      renderIntelDossier();
    }
  }

  let loadMapTabAssetsFn = null;

  function focusZone(regionId) {
    const target = regionId || "global";
    const activeTabBtn = document.querySelector(".tab-btn.is-active");
    const prevTab = activeTabBtn?.dataset?.tab;
    if (prevTab && prevTab !== "map") {
      const tabMeta = {
        overview: { en: "Back to Status", ko: "메인 현황으로 복귀", bEn: "FROM STATUS", bKo: "메인 현황" },
        signals: { en: "Return to Intel Feed", ko: "첩보 피드로 복귀", bEn: "FROM INTEL", bKo: "첩보 피드" },
        reports: { en: "Back to Reports", ko: "국방 리포트로 복귀", bEn: "FROM REPORTS", bKo: "국방 리포트" },
        markets: { en: "Back to War Markets", ko: "전쟁 시장으로 복귀", bEn: "FROM MARKETS", bKo: "전쟁 시장" },
        simulator: { en: "Return to Wargame", ko: "워게임으로 복귀", bEn: "FROM WARGAME", bKo: "워게임" },
      }[prevTab];
      if (tabMeta) {
        setReturnContext({
          sourceTab: prevTab,
          badgeEn: tabMeta.bEn,
          badgeKo: tabMeta.bKo,
          labelEn: tabMeta.en,
          labelKo: tabMeta.ko,
          detail: "",
        });
      }
    }
    window.WW3App?.switchTab?.("map");
    const runFocus = async () => {
      if (typeof loadMapTabAssetsFn === "function") {
        await loadMapTabAssetsFn();
      } else {
        await ensureMilDataLoaded();
        ensureLeafletMap();
      }
      window.requestAnimationFrame(() => {
        if (mapState.leafletMap) mapState.leafletMap.invalidateSize({ animate: false });
        zoomToRegion(target);
      });
    };
    runFocus();
  }

  function getLayerGroup(layerKey) {
    switch (layerKey) {
      case "zones": return mapState.zonesLayer;
      case "intel": return mapState.intelLayer;
      case "military": return mapState.militaryLayer;
      case "naval": return mapState.navalLayer;
      case "seismic": return mapState.seismicLayer;
      case "maritime": return mapState.maritimeLayer;
      case "alliances": return mapState.allianceLayer;
      case "orbat": return mapState.orbatLayer;
      case "liveRadar": return mapState.liveRadarLayer;
      case "weaponRange": return mapState.weaponRangeLayer;
      default: return null;
    }
  }

  function highlightMarker(marker) {
    document.querySelectorAll("#world-map-canvas .is-selected").forEach((n) => n.classList.remove("is-selected"));
    marker.getElement()?.querySelector("button")?.classList.add("is-selected");
  }

  function renderZonesLayer(appData, theaterById, isKo) {
    if (!mapState.leafletMap || !mapState.zonesLayer || !mapState.milData) return;
    const L = window.L;
    mapState.zonesLayer.clearLayers();
    if (!mapState.layersVisible.zones) return;
    for (const z of mapState.milData.flashpoint_zones || []) {
      const th = theaterById.get(z.id);
      const score = Number(th?.score ?? 35);
      const color = score >= 65 ? "#ef4444" : score >= 45 ? "#f59e0b" : "#eab308";

      const circle = L.circle([z.lat, z.lng], {
        radius: (z.radius_km || 800) * 1000,
        color,
        weight: 1.5,
        fillColor: color,
        fillOpacity: 0.14,
      });
      circle.on("click", () => {
        mapState.selectedZoneId = z.id;
        mapState.selectedHotspot = null;
        mapState.selectedAsset = null;
        mapState.selectedSeismic = null;
        setDossierMode("intel");
        renderIntelDossier();
      });
      circle.addTo(mapState.zonesLayer);

      const label = isKo && z.name_ko ? z.name_ko.split("·")[0].trim() : z.name.split("·")[0].trim();
      const badge = L.marker([z.lat, z.lng], {
        icon: L.divIcon({
          className: "map-zone-icon",
          html: `<button type="button" class="map-zone-pill ${score >= 65 ? "is-hot" : ""}">${escapeHtml(label)} · ${score.toFixed(0)}%</button>`,
          iconSize: [140, 26],
          iconAnchor: [70, 13],
        }),
      });
      badge.on("click", () => {
        mapState.selectedZoneId = z.id;
        mapState.selectedHotspot = null;
        mapState.selectedAsset = null;
        mapState.selectedSeismic = null;
        setDossierMode("intel");
        renderIntelDossier();
      });
      badge.addTo(mapState.zonesLayer);
    }
  }

  function renderIntelLayer(appData, isKo) {
    if (!mapState.leafletMap || !mapState.intelLayer || !mapState.milData) return;
    const L = window.L;
    mapState.intelLayer.clearLayers();
    if (!mapState.layersVisible.intel) return;
    const zoom = mapState.leafletMap.getZoom();
    const allClusters = geotagSignals(appData, mapState.milData);
    let clusters = allClusters;
    if (zoom <= 3 && allClusters.length > 10) {
      const selKey = mapState.selectedHotspot?.key;
      const priority = allClusters.filter((cl) => cl.hasHigh || cl.signals.length >= 2 || cl.key === selKey);
      clusters = priority.length >= 4
        ? priority
        : [...allClusters].sort((a, b) => (b.hasHigh - a.hasHigh) || (b.signals.length - a.signals.length)).slice(0, 10);
    }
    for (const cl of clusters) {
      const count = cl.signals.length;
      const isSel = mapState.selectedHotspot?.key === cl.key;
      const marker = L.marker([cl.lat, cl.lng], {
        icon: L.divIcon({
          className: "map-intel-icon",
          html: `<button type="button" class="map-intel-pin ${cl.hasHigh ? "is-high" : ""} ${isSel ? "is-selected" : ""}" title="${escapeHtml(isKo ? cl.place_ko : cl.place)}">📡 ${count}</button>`,
          iconSize: [48, 24],
          iconAnchor: [24, 12],
        }),
      });
      marker.on("click", () => {
        mapState.selectedHotspot = cl;
        mapState.selectedAsset = null;
        mapState.selectedSeismic = null;
        setDossierMode("intel");
        renderIntelDossier();
        highlightMarker(marker);
        const note = el("map-status-note");
        if (note) note.textContent = `${isKo ? cl.place_ko : cl.place} (${count})`;
      });
      marker.addTo(mapState.intelLayer);
    }
  }

  function renderNavalLayer(isKo) {
    if (!mapState.leafletMap || !mapState.navalLayer || !mapState.milData) return;
    const L = window.L;
    mapState.navalLayer.clearLayers();
    if (!mapState.layersVisible.naval) return;
    const isLowZoom = mapState.leafletMap.getZoom() <= 3;
    for (const asset of mapState.milData.strategic_assets || []) {
      const isSel = mapState.selectedAsset?.id === asset.id;
      const iconLabel = asset.asset_type === "nuclear_sub" ? "🔱" : asset.asset_type === "air_nuclear" ? "✈️" : "⚓";
      const refHtml = isLowZoom ? "" : `<span class="map-ref-tag">REF</span>`;
      const marker = L.marker([asset.lat, asset.lng], {
        icon: L.divIcon({
          className: "map-naval-icon",
          html: `<button type="button" class="map-naval-pin ${isLowZoom ? "is-compact" : ""} ${isSel ? "is-selected" : ""}" title="[REF] ${escapeHtml(isKo ? asset.name_ko : asset.name)}">${asset.flag} ${iconLabel}${refHtml}</button>`,
          iconSize: isLowZoom ? [48, 22] : [68, 24],
          iconAnchor: isLowZoom ? [24, 11] : [34, 12],
        }),
      });
      marker.on("click", () => {
        mapState.selectedAsset = asset;
        mapState.selectedHotspot = null;
        mapState.selectedSeismic = null;
        mapState.selectedAircraft = null;
        setDossierMode("intel");
        renderIntelDossier();
        highlightMarker(marker);
        const note = el("map-status-note");
        if (note) note.textContent = `[REF] ${isKo && asset.name_ko ? asset.name_ko : asset.name}`;
      });
      marker.addTo(mapState.navalLayer);
    }
  }

  function renderSeismicLayer(appData, isKo) {
    if (!mapState.leafletMap || !mapState.seismicLayer) return;
    const L = window.L;
    mapState.seismicLayer.clearLayers();
    if (!mapState.layersVisible.seismic) return;
    const zoom = mapState.leafletMap.getZoom();
    const events = appData?.seismic_events || [];
    const filtered = zoom <= 3
      ? events.filter((ev) => ev.category === "nuclear_watch" || Number(ev.mag || 0) >= 4.5 || ev.id === mapState.selectedSeismic?.id)
      : events;
    for (const ev of filtered) {
      const isNw = ev.category === "nuclear_watch";
      const isSel = mapState.selectedSeismic?.id === ev.id;
      const badgeGlyph = isNw ? "☢️" : "🫨";
      const marker = L.marker([ev.lat, ev.lng], {
        icon: L.divIcon({
          className: "map-seismic-icon",
          html: `<button type="button" class="map-seismic-pin ${isNw ? "is-watch" : ""} ${isSel ? "is-selected" : ""}" title="${escapeHtml(ev.place)}">${badgeGlyph} M${Number(ev.mag || 0).toFixed(1)}</button>`,
          iconSize: [58, 24],
          iconAnchor: [29, 12],
        }),
      });
      marker.on("click", () => {
        mapState.selectedSeismic = ev;
        mapState.selectedHotspot = null;
        mapState.selectedAsset = null;
        mapState.selectedAircraft = null;
        setDossierMode("intel");
        renderIntelDossier();
        highlightMarker(marker);
        const note = el("map-status-note");
        if (note) note.textContent = `M${Number(ev.mag || 0).toFixed(1)} · ${isKo && ev.watch_site_ko ? ev.watch_site_ko : ev.place}`;
      });
      marker.addTo(mapState.seismicLayer);
    }
  }

  function renderMilitaryLayer(isKo) {
    if (!mapState.leafletMap || !mapState.militaryLayer || !mapState.milData) return;
    const L = window.L;
    mapState.militaryLayer.clearLayers();
    if (!mapState.layersVisible.military) return;
    for (const c of mapState.milData.countries || []) {
      const isSelected = c.id === mapState.selectedCountryId || (mapState.vsMode && c.id === mapState.compareCountryId);
      const marker = L.marker([c.lat, c.lng], {
        icon: L.divIcon({
          className: "map-mil-icon",
          html: `<button type="button" class="map-mil-pin ${isSelected ? "is-selected" : ""}" title="${escapeHtml(isKo ? c.name_ko : c.name)} (GFP #${c.rank})">${c.flag} #${c.rank}</button>`,
          iconSize: [54, 24],
          iconAnchor: [27, 12],
        }),
      });
      marker.on("click", () => {
        if (mapState.vsMode && c.id !== mapState.selectedCountryId) {
          mapState.compareCountryId = c.id;
        } else {
          mapState.selectedCountryId = c.id;
          mapState.selectedUnitId = null;
        }
        setDossierMode("military");
        renderMilitaryDossier();
        if (mapState.layersVisible.orbat) syncSingleLayer("orbat", { force: true });
        if (mapState.layersVisible.alliances) syncSingleLayer("alliances", { force: true });
        highlightMarker(marker);
        const note = el("map-status-note");
        if (note) note.textContent = `${c.flag} ${isKo ? c.name_ko : c.name} · GFP #${c.rank}`;
      });
      marker.addTo(mapState.militaryLayer);
    }
  }

  function syncSingleLayer(layerKey, opts = {}) {
    if (!mapState.leafletMap) return;
    const group = getLayerGroup(layerKey);
    if (!group) return;
    const visible = Boolean(mapState.layersVisible[layerKey]);
    if (!visible) {
      if (mapState.leafletMap.hasLayer(group)) {
        mapState.leafletMap.removeLayer(group);
      }
      return;
    }

    const needsRender = opts.force || mapState.layerDirty[layerKey] || group.getLayers().length === 0;
    if (needsRender) {
      const appData = getAppData();
      const isKo = getLang() === "ko";
      const theaterById = new Map((appData?.theaters || []).map((t) => [t.id, t]));
      switch (layerKey) {
        case "zones": renderZonesLayer(appData, theaterById, isKo); break;
        case "intel": renderIntelLayer(appData, isKo); break;
        case "military": renderMilitaryLayer(isKo); break;
        case "naval": renderNavalLayer(isKo); break;
        case "seismic": renderSeismicLayer(appData, isKo); break;
        case "maritime": renderMaritimeGrayZoneLayer(appData, theaterById, isKo); break;
        case "alliances": renderAllianceLayer(); break;
        case "orbat": renderOrbatLayer(); break;
        case "liveRadar": renderLiveRadarLayer(); break;
        case "weaponRange": renderWeaponRangeLayer(); break;
      }
      mapState.layerDirty[layerKey] = false;
    }
    if (!mapState.leafletMap.hasLayer(group)) {
      group.addTo(mapState.leafletMap);
    }
  }

  function renderMapMarkers() {
    if (!mapState.milData) return;
    const appData = getAppData();
    if (!mapState.leafletMap) {
      if (typeof window.L === "undefined") renderSvgFallbackMap();
      return;
    }

    const isKo = getLang() === "ko";
    const theaterById = new Map((appData?.theaters || []).map((t) => [t.id, t]));

    for (const key of Object.keys(mapState.layerDirty)) {
      mapState.layerDirty[key] = true;
    }

    // Always keep the 4-chokepoint bar fresh even when the maritime map overlay is toggled off
    renderMaritimeGrayZoneLayer(appData, theaterById, isKo);
    mapState.layerDirty.maritime = !mapState.layersVisible.maritime;

    for (const key of Object.keys(mapState.layersVisible)) {
      if (key === "maritime") {
        const grp = mapState.maritimeLayer;
        if (grp) {
          if (mapState.layersVisible.maritime && !mapState.leafletMap.hasLayer(grp)) grp.addTo(mapState.leafletMap);
          else if (!mapState.layersVisible.maritime && mapState.leafletMap.hasLayer(grp)) mapState.leafletMap.removeLayer(grp);
        }
        continue;
      }
      syncSingleLayer(key);
    }
  }

  const MARITIME_CHOKEPOINTS = [
    {
      id: "hormuz",
      lat: 26.56,
      lng: 56.25,
      name: "Strait of Hormuz",
      name_ko: "호르무즈 해협",
      theater: "ME-HORMUZ",
      theaterId: "middle_east",
      share: "~20% global seaborne oil",
      share_ko: "세계 원유 해상물동량 ~20%",
      keywords: ["hormuz", "persian gulf", "tanker", "bandar abbas", "irgc navy", "호르무즈", "유조선", "페르시아만"],
      baseRisk: 28,
    },
    {
      id: "bab_el_mandeb",
      lat: 12.58,
      lng: 43.33,
      name: "Bab al-Mandab / Red Sea",
      name_ko: "바브엘만데브·홍해",
      theater: "ME-HORMUZ",
      theaterId: "middle_east",
      share: "~12% global container & Suez route",
      share_ko: "세계 컨테이너·수에즈 항로 ~12%",
      keywords: ["red sea", "houthi", "bab el-mandeb", "bab al-mandab", "aden", "suez", "홍해", "후티", "수에즈", "아덴만"],
      baseRisk: 46,
    },
    {
      id: "taiwan_strait",
      lat: 24.2,
      lng: 119.8,
      name: "Taiwan Strait",
      name_ko: "대만해협",
      theater: "EA-STRAIT",
      theaterId: "east_asia",
      share: "Global semi & East Asia artery",
      share_ko: "글로벌 반도체·동아시아 핵심 항로",
      keywords: ["taiwan strait", "median line", "taiwan", "pla navy", "kinmen", "대만해협", "대만", "중간선", "진먼"],
      baseRisk: 24,
    },
    {
      id: "malacca",
      lat: 2.5,
      lng: 101.2,
      name: "Strait of Malacca",
      name_ko: "말라카 해협",
      theater: "EA-STRAIT",
      theaterId: "east_asia",
      share: "~30% world trade · East Asia energy",
      share_ko: "세계 해상교역 ~30% · 한·일 에너지 생명선",
      keywords: ["malacca", "south china sea", "spratly", "scarborough", "말라카", "남중국해"],
      baseRisk: 14,
    },
  ];

  const SUBSEA_CABLE_CORRIDORS = [
    {
      id: "cable_redsea",
      name: "Red Sea – Suez Subsea Cable Corridor",
      name_ko: "홍해–수에즈 해저케이블 회랑",
      note: "Carries ~90% of Europe–Asia subsea data capacity; acute anchor-drag & Houthi sabotage exposure.",
      note_ko: "유럽–아시아 해저 데이터 트래픽 약 90% 통과 구간; 닻 끌림·사보타주 취약성 최상.",
      coords: [[31.2, 32.3], [27.5, 34.4], [20.5, 38.6], [12.6, 43.3], [12.2, 48.0]],
    },
    {
      id: "cable_taiwan",
      name: "Taiwan – Luzon Strait Cable Corridor",
      name_ko: "대만–루손 해협 해저케이블 회랑",
      note: "Primary financial & cloud interconnect linking Taiwan, Japan, Korea, and SE Asia.",
      note_ko: "대만·한국·일본·동남아를 잇는 금융·반도체 클라우드 핵심 해저망.",
      coords: [[25.2, 121.6], [23.4, 121.8], [21.0, 120.8], [18.6, 120.5], [14.6, 120.2]],
    },
    {
      id: "cable_baltic",
      name: "Baltic Sea Subsea Cables & Pipelines",
      name_ko: "발트해 해저케이블·파이프라인 회랑",
      note: "Shallow seabed (~55m avg) vulnerable to shadow-fleet gray-zone severing.",
      note_ko: "평균 수심 55m의 천해 지형으로 그림자 함대 닻 절단 등 회색지대 위협 집중 구역.",
      coords: [[60.1, 24.9], [59.3, 21.8], [56.8, 19.1], [54.8, 14.5]],
    },
    {
      id: "cable_northsea",
      name: "North Sea / Trans-Atlantic Subsea Corridor",
      name_ko: "북해–대서양 해저케이블 회랑",
      note: "NATO C4ISR & transatlantic interbank clearing fiber routes near GIUK gap.",
      note_ko: "NATO 지휘통신 및 대서양 횡단 금융결제 광케이블 핵심 경로(GIUK 갭 인접).",
      coords: [[58.8, 5.2], [57.2, 1.5], [54.5, -2.8], [51.8, -9.8]],
    },
  ];

  const GPS_JAMMING_ZONES = [
    {
      id: "gps_baltic",
      lat: 55.2,
      lng: 20.5,
      radius_km: 360,
      name: "Baltic / Kaliningrad GNSS Jamming Zone",
      name_ko: "발트해·칼리닌그라드 GPS 재밍권",
      note: "Persistent Russian EW interference affecting civil aviation & maritime AIS across Poland/Finland/Baltics.",
      note_ko: "칼리닌그라드 발 전자전(EW) 교란 상시 포착 — 민간 항공·선박 AIS 항법 장애 빈발.",
    },
    {
      id: "gps_blacksea",
      lat: 44.6,
      lng: 33.8,
      radius_km: 340,
      name: "Black Sea / Crimea EW & Spoofing Zone",
      name_ko: "흑해·크림반도 EW·GPS 스푸핑권",
      note: "High-intensity anti-drone GNSS spoofing & radar jamming across Crimea and grain corridors.",
      note_ko: "드론 방어용 고출력 GPS 스푸핑 및 해상 곡물 항로 전파 교란 구역.",
    },
    {
      id: "gps_levant",
      lat: 33.2,
      lng: 35.1,
      radius_km: 320,
      name: "Eastern Med / Levant GPS Spoofing Zone",
      name_ko: "동지중해·레반트 GPS 스푸핑권",
      note: "Widespread defensive GNSS denial & position spoofing across Israel, Lebanon, Cyprus & Jordan.",
      note_ko: "미사일·드론 유도를 차단하기 위한 광역 GPS 기만(스푸핑) 상시 가동 구역.",
    },
    {
      id: "gps_nll",
      lat: 37.8,
      lng: 125.7,
      radius_km: 220,
      name: "Yellow Sea / NLL GPS Jamming Watch",
      name_ko: "서해 NLL·수도권 GPS 교란 감시권",
      note: "Periodic DPRK border-area GPS jamming targeting West Sea islands, shipping & Incheon approach.",
      note_ko: "북한 접경발 서해 5도·선박·인천공항 접근 항로 대상 간헐적 GPS 전파 교란 감시권.",
    },
  ];

  function evaluateChokepoint(cp, appData, theaterById) {
    const signals = appData?.signals || [];
    const disruptRe = /(blockade|seized|struck|missile|drone|mine|attack|reroute|closed|closure|suspend|tanker hit|봉쇄|나포|피격|기뢰|우회|중단)/i;
    let matchedCount = 0;
    let highDisruptCount = 0;

    for (const sig of signals) {
      const hay = `${sig.title || ""} ${sig.summary || ""}`.toLowerCase();
      if (cp.keywords.some((kw) => matchesKeyword(hay, kw))) {
        matchedCount += 1;
        if (sig.impact === "HIGH" || disruptRe.test(hay)) {
          highDisruptCount += 1;
        }
      }
    }

    const thScore = Number(theaterById?.get(cp.theaterId)?.score ?? 35);
    const firmsCount = Number(appData?.physical_sensors?.firms?.by_theater?.[cp.theater]?.high_frp_count || 0);
    const riskScore = Math.min(
      99,
      Math.round(cp.baseRisk + Math.max(0, thScore - 35) * 0.45 + matchedCount * 6 + highDisruptCount * 9 + Math.min(8, firmsCount))
    );

    let status = "open";
    if (riskScore >= 68 || highDisruptCount >= 2) {
      status = "alert";
    } else if (riskScore >= 42 || matchedCount >= 2 || highDisruptCount >= 1) {
      status = "warn";
    }

    return { ...cp, riskScore, status, matchedCount, highDisruptCount, thScore };
  }

  function renderMaritimeGrayZoneLayer(appData, theaterById, isKo) {
    const evaluated = MARITIME_CHOKEPOINTS.map((cp) => evaluateChokepoint(cp, appData, theaterById));
    const bar = el("map-chokepoint-bar");
    if (bar) {
      const statusMeta = {
        alert: { ko: "경보 · 봉쇄위험", en: "BLOCKADE RISK", cls: "is-alert" },
        warn: { ko: "우회 · 긴장", en: "REROUTE / TENSE", cls: "is-warn" },
        open: { ko: "정상 통항", en: "OPEN", cls: "is-open" },
      };
      bar.innerHTML = evaluated
        .map((cp) => {
          const st = statusMeta[cp.status] || statusMeta.open;
          const title = isKo ? cp.name_ko : cp.name;
          const share = isKo ? cp.share_ko : cp.share;
          const sigText = isKo
            ? (cp.matchedCount > 0 ? `관련 첩보 ${cp.matchedCount}건` : `전구 열기 ${cp.thScore.toFixed(0)}%`)
            : (cp.matchedCount > 0 ? `${cp.matchedCount} live signals` : `Theater ${cp.thScore.toFixed(0)}%`);
          return `
            <button type="button" class="chokepoint-card ${st.cls}" data-chokepoint-fly="${escapeHtml(cp.id)}" title="${escapeHtml(title)}">
              <div class="chokepoint-top">
                <strong class="chokepoint-name">⚓ ${escapeHtml(title)}</strong>
                <span class="chokepoint-badge ${st.cls}">${escapeHtml(isKo ? st.ko : st.en)}</span>
              </div>
              <div class="chokepoint-meta">${escapeHtml(share)}</div>
              <div class="chokepoint-foot">
                <span class="mono-tag">RISK ${cp.riskScore}%</span>
                <span class="chokepoint-sig">${escapeHtml(sigText)}</span>
              </div>
            </button>
          `;
        })
        .join("");

      bar.querySelectorAll("[data-chokepoint-fly]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const cid = btn.dataset.chokepointFly;
          const cp = evaluated.find((c) => c.id === cid);
          if (!cp) return;
          if (!mapState.layersVisible.maritime) {
            mapState.layersVisible.maritime = true;
            const chk = document.querySelector('[data-map-layer="maritime"]');
            if (chk) chk.checked = true;
            syncSingleLayer("maritime", { force: true });
          }
          if (mapState.leafletMap) {
            const marker = mapState.chokepointMarkers.get(cp.id);
            mapState.leafletMap.once("moveend", () => {
              if (marker && mapState.leafletMap?.hasLayer(marker)) marker.openPopup();
            });
            mapState.leafletMap.flyTo([cp.lat, cp.lng], 5, { duration: 0.75 });
          }
          const note = el("map-status-note");
          if (note) note.textContent = `⚓ ${isKo ? cp.name_ko : cp.name} · RISK ${cp.riskScore}%`;
        });
      });
    }

    if (!mapState.leafletMap || !mapState.maritimeLayer) return;
    mapState.maritimeLayer.clearLayers();
    mapState.chokepointMarkers.clear();
    if (!mapState.layersVisible.maritime) return;

    const L = window.L;

    // 1. Subsea cable vulnerability corridors (dashed cyan polylines)
    for (const cable of SUBSEA_CABLE_CORRIDORS) {
      const title = isKo ? cable.name_ko : cable.name;
      const desc = isKo ? cable.note_ko : cable.note;
      const poly = L.polyline(cable.coords, {
        color: "#06b6d4",
        weight: 2.2,
        opacity: 0.72,
        dashArray: "5 6",
      });
      poly.bindPopup(
        `<div class="maritime-popup">
          <div class="maritime-popup-kicker">🔌 ${isKo ? "해저케이블 취약 회랑" : "SUBSEA CABLE CORRIDOR"}</div>
          <strong>${escapeHtml(title)}</strong>
          <p>${escapeHtml(desc)}</p>
        </div>`,
        { maxWidth: 265, className: "orbat-leaflet-popup" }
      );
      poly.addTo(mapState.maritimeLayer);
    }

    // 2. EW / GPS Jamming vulnerability zones (subtle amber dashed circles)
    for (const jam of GPS_JAMMING_ZONES) {
      const title = isKo ? jam.name_ko : jam.name;
      const desc = isKo ? jam.note_ko : jam.note;
      const circle = L.circle([jam.lat, jam.lng], {
        radius: jam.radius_km * 1000,
        color: "#f59e0b",
        weight: 1.4,
        dashArray: "4 5",
        fillColor: "#f59e0b",
        fillOpacity: 0.08,
      });
      circle.bindPopup(
        `<div class="maritime-popup">
          <div class="maritime-popup-kicker">📡 ${isKo ? "전자전 · GPS 재밍 취약 구역" : "EW / GPS JAMMING ZONE"}</div>
          <strong>${escapeHtml(title)}</strong>
          <p>${escapeHtml(desc)}</p>
        </div>`,
        { maxWidth: 265, className: "orbat-leaflet-popup" }
      );
      circle.addTo(mapState.maritimeLayer);
    }

    // 3. 4 Strategic Maritime Chokepoint markers
    for (const cp of evaluated) {
      const title = isKo ? cp.name_ko : cp.name;
      const share = isKo ? cp.share_ko : cp.share;
      const stLabel =
        cp.status === "alert"
          ? (isKo ? "경보 / BLOCKADE RISK" : "BLOCKADE RISK")
          : cp.status === "warn"
            ? (isKo ? "우회·긴장 / REROUTE" : "REROUTE / TENSE")
            : (isKo ? "정상 / OPEN" : "OPEN");
      const shortName = isKo ? cp.name_ko.split("·")[0].replace(" 해협", "") : cp.name.split("/")[0].replace("Strait of ", "").trim();
      const marker = L.marker([cp.lat, cp.lng], {
        zIndexOffset: 650,
        icon: L.divIcon({
          className: "map-maritime-icon",
          html: `<button type="button" class="maritime-choke-pin is-${cp.status}" title="${escapeHtml(title)} (${stLabel})">⚓ ${escapeHtml(shortName)}</button>`,
          iconSize: [94, 22],
          iconAnchor: [47, 11],
        }),
      });
      marker.bindPopup(
        `<div class="maritime-popup">
          <div class="maritime-popup-kicker">⚓ ${isKo ? "전략 해상 초크포인트" : "STRATEGIC CHOKEPOINT"} · ${escapeHtml(stLabel)}</div>
          <strong>${escapeHtml(title)}</strong>
          <p>${escapeHtml(share)}</p>
          <div class="maritime-popup-stats">
            <span>${isKo ? "통항 리스크" : "Transit Risk"}: <strong>${cp.riskScore}%</strong></span>
            <span>${isKo ? "실시간 첩보" : "Live Signals"}: <strong>${cp.matchedCount}</strong></span>
          </div>
        </div>`,
        { maxWidth: 270, className: "orbat-leaflet-popup" }
      );
      marker.on("click", () => {
        const note = el("map-status-note");
        if (note) note.textContent = `⚓ ${title} · ${stLabel} (${cp.riskScore}%)`;
      });
      marker.addTo(mapState.maritimeLayer);
      mapState.chokepointMarkers.set(cp.id, marker);
    }
  }

  const ALLIANCE_LINKS = [
    {
      from: "USA",
      to: "GBR",
      group: "nato",
      color: "#38bdf8",
      dash: "6 5",
      curve: 0.22,
      name: "NATO Article 5 Collective Defense",
      name_ko: "NATO 북대서양조약 제5조 (집단방위)",
      clause: "Armed attack against one NATO ally is considered an attack against all 32 members.",
      clause_ko: "회원국 1곳에 대한 무력공격은 32개 전체 회원국에 대한 공격으로 간주·즉각 집단대응.",
    },
    {
      from: "GBR",
      to: "FRA",
      group: "nato",
      color: "#38bdf8",
      dash: "6 5",
      curve: 0.18,
      name: "NATO · Lancaster House Nuclear & Defense Treaty",
      name_ko: "NATO · 영불 랭커스터 하우스 방위·핵 공조",
      clause: "Joint Expeditionary Force and nuclear deterrence coordination across Europe.",
      clause_ko: "유럽 내 두 핵보유국(영·프) 간 합동원정군 및 핵억제 공조 체계.",
    },
    {
      from: "FRA",
      to: "DEU",
      group: "nato",
      color: "#38bdf8",
      dash: "6 5",
      curve: 0.16,
      name: "NATO · Franco-German Brigade & EU Core",
      name_ko: "NATO · 독불 여단 및 유럽 핵심 방위축",
      clause: "Collective defense backbone of Western & Central Europe.",
      clause_ko: "서·중부 유럽 집단방위 및 방산 통합의 핵심 축.",
    },
    {
      from: "DEU",
      to: "POL",
      group: "nato",
      color: "#38bdf8",
      dash: "6 5",
      curve: 0.18,
      name: "NATO Eastern Flank Shield",
      name_ko: "NATO 동부 전선 방어축 (독일-폴란드)",
      clause: "Rapid reinforcement corridor to Suwalki Gap and Eastern Europe.",
      clause_ko: "수바우키 회랑 및 동부 전선 신속 증원 군수·기갑 회랑.",
    },
    {
      from: "POL",
      to: "TUR",
      group: "nato",
      color: "#38bdf8",
      dash: "6 5",
      curve: -0.18,
      name: "NATO Black Sea & Southern Flank",
      name_ko: "NATO 흑해·남부 전선 연계축",
      clause: "NATO Black Sea deterrence and Bosporus Strait strategic control.",
      clause_ko: "흑해 억제력 및 보스포루스 해협 전략 통제 연계.",
    },
    {
      from: "USA",
      to: "KOR",
      group: "indopac",
      color: "#06b6d4",
      dash: "7 4",
      curve: 0.18,
      name: "ROK-US Mutual Defense Treaty (1953)",
      name_ko: "한미상호방위조약 (1953) · 워싱턴 선언",
      clause: "Article III mutual defense + NCG extended nuclear deterrence & USFK.",
      clause_ko: "제3조 상호방위 의무 · 핵협의그룹(NCG) 확장억제 및 주한미군 상시 주둔.",
    },
    {
      from: "USA",
      to: "JPN",
      group: "indopac",
      color: "#06b6d4",
      dash: "7 4",
      curve: 0.12,
      name: "US-Japan Security Treaty (Article 5)",
      name_ko: "미일안보조약 제5조 · 7함대 전진배치",
      clause: "Mutual defense of Japanese territories + US 7th Fleet (Yokosuka) forward hub.",
      clause_ko: "일본 시정권 하 영토 공동방위 및 미 7함대(요코스카) 전진 기지.",
    },
    {
      from: "KOR",
      to: "JPN",
      group: "indopac",
      color: "#06b6d4",
      dash: "4 5",
      curve: -0.22,
      name: "US-ROK-Japan Trilateral Security Framework",
      name_ko: "한·미·일 캠프 데이비드 안보 공조",
      clause: "Real-time North Korean missile warning data sharing & Freedom Edge exercises.",
      clause_ko: "북한 미사일 경보정보 실시간 공유 및 프리덤 에지 3국 연합훈련.",
    },
    {
      from: "USA",
      to: "ISR",
      group: "bilateral",
      color: "#f59e0b",
      dash: "4 6",
      curve: 0.14,
      name: "US-Israel Strategic Alliance (QME)",
      name_ko: "미·이스라엘 전략동맹 (질적군사우위 법제화)",
      clause: "Legally mandated Qualitative Military Edge (QME) & integrated missile defense.",
      clause_ko: "미국 의회 법제화 질적군사우위(QME) 보장 및 통합 미사일 방어 공조.",
    },
    {
      from: "USA",
      to: "TWN",
      group: "bilateral",
      color: "#f59e0b",
      dash: "4 6",
      curve: -0.1,
      name: "Taiwan Relations Act (TRA) Security Tie",
      name_ko: "미국 대만관계법(TRA) 안보 지원축",
      clause: "Defensive arms supply & strategic deterrence against cross-strait coercion.",
      clause_ko: "대만 방어용 무기 공급 및 양안 무력 현상변경 억제 원칙.",
    },
    {
      from: "RUS",
      to: "PRK",
      group: "axis",
      color: "#ef4444",
      dash: "6 4",
      curve: 0.22,
      name: "Russia-DPRK Comprehensive Strategic Partnership (Art. 4)",
      name_ko: "북·러 포괄적 전략 동반자 조약 제4조 (상호군사원조)",
      clause: "Article 4 pledges immediate military assistance if either party is invaded.",
      clause_ko: "제4조: 일방이 무력 침공으로 전쟁 상태에 처할 시 지체 없이 군사·기타 원조 제공.",
    },
    {
      from: "RUS",
      to: "CHN",
      group: "axis",
      color: "#ef4444",
      dash: "6 4",
      curve: -0.18,
      name: "Russia-China Strategic Partnership",
      name_ko: "중·러 '무제한 협력' 전략 축",
      clause: "Joint bomber/naval patrols, dual-use supply chains & diplomatic alignment.",
      clause_ko: "폭격기·해군 연합초계, 이중용도 공급망 및 반서방 전략 공조.",
    },
    {
      from: "RUS",
      to: "IRN",
      group: "axis",
      color: "#ef4444",
      dash: "6 4",
      curve: -0.22,
      name: "Russia-Iran Military & Drone Axis",
      name_ko: "러·이란 군사·드론·미사일 협력축",
      clause: "Shahed UAV production, ballistic missile transfers & air-defense cooperation.",
      clause_ko: "샤헤드 드론 합작 생산, 탄도미사일·방공망 기술 협력.",
    },
  ];

  function buildArcPoints(lat1, lng1, lat2, lng2, curve = 0.18) {
    const pts = [];
    const steps = 22;
    const midLat = (lat1 + lat2) / 2;
    const midLng = (lng1 + lng2) / 2;
    const dLat = lat2 - lat1;
    const dLng = lng2 - lng1;
    const ctrlLat = Math.max(-72, Math.min(76, midLat + Math.abs(dLng) * curve * 0.35 - dLng * curve * 0.08));
    const ctrlLng = midLng - dLat * curve * 0.25;

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const inv = 1 - t;
      const lat = inv * inv * lat1 + 2 * inv * t * ctrlLat + t * t * lat2;
      const lng = inv * inv * lng1 + 2 * inv * t * ctrlLng + t * t * lng2;
      pts.push([lat, lng]);
    }
    return pts;
  }

  function renderAllianceLayer() {
    if (!mapState.leafletMap || !mapState.allianceLayer || !mapState.milData) return;
    mapState.allianceLayer.clearLayers();
    if (!mapState.layersVisible.alliances) return;

    const L = window.L;
    const isKo = getLang() === "ko";
    const byId = new Map((mapState.milData.countries || []).map((c) => [c.id, c]));

    for (const link of ALLIANCE_LINKS) {
      const cA = byId.get(link.from);
      const cB = byId.get(link.to);
      if (!cA || !cB) continue;

      const pts = buildArcPoints(cA.lat, cA.lng, cB.lat, cB.lng, link.curve);
      const isHighlight =
        mapState.selectedCountryId === link.from ||
        mapState.selectedCountryId === link.to;

      const poly = L.polyline(pts, {
        color: link.color,
        weight: isHighlight ? 3.2 : 2,
        opacity: isHighlight ? 0.92 : 0.62,
        dashArray: link.dash,
        className: `alliance-arc is-${link.group}`,
      });

      const title = isKo ? link.name_ko : link.name;
      const clause = isKo ? link.clause_ko : link.clause;
      const members = `${cA.flag} ${isKo ? cA.name_ko : cA.name} ↔ ${cB.flag} ${isKo ? cB.name_ko : cB.name}`;

      poly.bindPopup(
        `<div class="alliance-popup">
          <div class="alliance-popup-head"><strong>${escapeHtml(title)}</strong></div>
          <div class="alliance-popup-members">${escapeHtml(members)}</div>
          <p class="alliance-popup-clause">${escapeHtml(clause)}</p>
        </div>`,
        { maxWidth: 280, className: "orbat-leaflet-popup" }
      );

      poly.on("click", () => {
        const note = el("map-status-note");
        if (note) note.textContent = title;
      });

      poly.addTo(mapState.allianceLayer);
    }
  }

  const BRANCH_META = {
    army: { glyph: "🪖", ko: "육군", en: "Army" },
    navy: { glyph: "⚓", ko: "해군", en: "Navy" },
    air: { glyph: "✈️", ko: "공군", en: "Air" },
    missile: { glyph: "🚀", ko: "미사일/방공", en: "Missile" },
    joint: { glyph: "⭐", ko: "합동/전구", en: "Joint" },
  };

  function renderOrbatLayer(options = {}) {
    if (!mapState.leafletMap || !mapState.orbatLayer || !mapState.milData) return;
    const shouldOpenSelected = options?.openSelectedPopup === true;
    mapState.orbatLayer.clearLayers();
    if (!mapState.layersVisible.orbat) return;

    const L = window.L;
    const isKo = getLang() === "ko";
    const zoom = mapState.leafletMap.getZoom();
    const showAllOnZoom = zoom >= 5;
    const primaryIds = new Set([mapState.selectedCountryId]);
    if (mapState.vsMode && mapState.compareCountryId) primaryIds.add(mapState.compareCountryId);

    for (const c of mapState.milData.countries || []) {
      const isPrimary = primaryIds.has(c.id);
      if (!isPrimary && !showAllOnZoom) continue;

      for (const u of c.orbat_units || []) {
        const lat = Number(u.lat);
        const lng = Number(u.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        const bMeta = BRANCH_META[u.branch] || BRANCH_META.army;
        const isSel = mapState.selectedUnitId === u.id;
        const shortLabel = isKo ? (u.echelon || bMeta.ko) : (u.name.split(" ").slice(0, 2).join(" "));
        const unitTitle = isKo && u.name_ko ? u.name_ko : u.name;
        const unitBase = isKo && u.base_ko ? u.base_ko : u.base;
        const unitRole = isKo && u.role_ko ? u.role_ko : u.role;
        const unitEquip = isKo && u.equipment_ko ? u.equipment_ko : u.equipment;

        const marker = L.marker([lat, lng], {
          zIndexOffset: isSel ? 900 : isPrimary ? 500 : 200,
          icon: L.divIcon({
            className: "map-orbat-icon",
            html: `<button type="button" class="orbat-pin is-${escapeHtml(u.branch || "army")} ${isPrimary ? "is-primary" : "is-ambient"} ${isSel ? "is-selected" : ""}" title="${escapeHtml(`${c.flag} ${unitTitle} (${unitBase})`)}">${c.flag} ${bMeta.glyph} <span>${escapeHtml(shortLabel)}</span></button>`,
            iconSize: [110, 22],
            iconAnchor: [55, 11],
          }),
        });

        marker.bindPopup(
          `<div class="orbat-popup">
            <div class="orbat-popup-head"><strong>${c.flag} ${escapeHtml(unitTitle)}</strong></div>
            <div class="orbat-popup-meta">${bMeta.glyph} ${escapeHtml(isKo ? bMeta.ko : bMeta.en)} · ${escapeHtml(u.echelon || "")} · 📍 ${escapeHtml(unitBase)}</div>
            <p class="orbat-popup-role">${escapeHtml(unitRole)}</p>
            <div class="orbat-popup-equip"><strong>${isKo ? "핵심 전력" : "Key Assets"}:</strong> ${escapeHtml(unitEquip)}</div>
          </div>`,
          { maxWidth: 270, className: "orbat-leaflet-popup" }
        );

        marker.on("click", () => {
          mapState.selectedCountryId = c.id;
          mapState.selectedUnitId = u.id;
          setDossierMode("military");
          renderMilitaryDossier();
          const note = el("map-status-note");
          if (note) note.textContent = `${c.flag} ${unitTitle} · ${unitBase}`;
        });

        marker.addTo(mapState.orbatLayer);
        if (shouldOpenSelected && isSel) {
          marker.openPopup();
        }
      }
    }
  }

  function renderLiveRadarLayer() {
    if (!mapState.leafletMap || !mapState.liveRadarLayer) return;
    mapState.liveRadarLayer.clearLayers();
    if (!mapState.layersVisible.liveRadar) return;
    const L = window.L;
    const isKo = getLang() === "ko";
    const ft = window.WW3App?.getFlashTelemetry?.();
    if (!ft) return;

    const notable = Array.isArray(ft.adsb_mil?.notable) ? ft.adsb_mil.notable : [];
    for (const ac of notable) {
      const lat = Number(ac.lat);
      const lon = Number(ac.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const isStrat = ac.category === "STRATEGIC" || ac.category === "BOMBER";
      const label = escapeHtml(ac.callsign || ac.type || "MIL");
      const marker = L.marker([lat, lon], {
        icon: L.divIcon({
          className: "map-adsb-icon",
          html: `<button type="button" class="map-adsb-pin ${isStrat ? "is-strategic" : ""}" title="ADS-B LIVE: ${label} (${escapeHtml(ac.type || "MIL")})">✈️ ${label}</button>`,
          iconSize: [86, 22],
          iconAnchor: [43, 11],
        }),
      });
      marker.on("click", () => {
        mapState.selectedAircraft = ac;
        mapState.selectedAsset = null;
        mapState.selectedHotspot = null;
        mapState.selectedSeismic = null;
        setDossierMode("intel");
        renderIntelDossier();
        document.querySelectorAll("#world-map-canvas .is-selected").forEach((n) => n.classList.remove("is-selected"));
        marker.getElement()?.querySelector("button")?.classList.add("is-selected");
        const note = el("map-status-note");
        if (note) note.textContent = `ADS-B LIVE · ${ac.callsign || "MIL"} (${ac.type || "MIL"})`;
      });
      marker.addTo(mapState.liveRadarLayer);
    }

    const uaActive = Number(ft.air_raid?.ukraine?.active_count || 0);
    if (uaActive > 0) {
      const uaMarker = L.marker([49.0, 32.2], {
        icon: L.divIcon({
          className: "map-siren-icon",
          html: `<button type="button" class="map-siren-pulse" title="${isKo ? `우크라이나 ${uaActive}개 주 공습경보 발령 중` : `Ukraine Air Raid Active (${uaActive} oblasts)`}">🚨 UA ${uaActive}</button>`,
          iconSize: [74, 24],
          iconAnchor: [37, 12],
        }),
      });
      uaMarker.on("click", () => {
        focusZone("eastern_europe");
      });
      uaMarker.addTo(mapState.liveRadarLayer);
    }

    const ilActive = Number(ft.air_raid?.israel?.active_count || 0);
    if (ilActive > 0) {
      const ilMarker = L.marker([32.1, 34.8], {
        icon: L.divIcon({
          className: "map-siren-icon",
          html: `<button type="button" class="map-siren-pulse" title="${isKo ? `이스라엘 ${ilActive}개 구역 공습경보 발령 중` : `Israel Red Alert Active (${ilActive} areas)`}">🚨 IL ${ilActive}</button>`,
          iconSize: [70, 24],
          iconAnchor: [35, 12],
        }),
      });
      ilMarker.on("click", () => {
        focusZone("middle_east");
      });
      ilMarker.addTo(mapState.liveRadarLayer);
    }
  }

  function renderSvgFallbackMap() {
    const canvas = el("world-map-canvas");
    if (!canvas || !mapState.milData) return;
    const isKo = getLang() === "ko";
    const appData = getAppData();
    const proj = (lat, lng) => ({
      x: ((lng + 180) / 360) * 1000,
      y: ((90 - lat) / 180) * 500,
    });
    const clusters = geotagSignals(appData, mapState.milData);
    const zoneSvg = (mapState.milData.flashpoint_zones || [])
      .map((z) => {
        const pt = proj(z.lat, z.lng);
        return `<g class="svg-map-node" data-svg-zone="${escapeHtml(z.id)}">
          <circle cx="${pt.x}" cy="${pt.y}" r="28" fill="rgba(245,158,11,0.18)" stroke="#f59e0b" stroke-width="1.5" />
          <text x="${pt.x}" y="${pt.y + 4}" text-anchor="middle" fill="#f59e0b" font-size="11">${escapeHtml((isKo ? z.name_ko : z.name).split("·")[0])}</text>
        </g>`;
      })
      .join("");
    const pinSvg = clusters
      .map((cl) => {
        const pt = proj(cl.lat, cl.lng);
        return `<g class="svg-map-node" data-svg-pin="${escapeHtml(cl.key)}">
          <circle cx="${pt.x}" cy="${pt.y}" r="10" fill="${cl.hasHigh ? "#ef4444" : "#3b82f6"}" />
          <text x="${pt.x}" y="${pt.y + 3}" text-anchor="middle" fill="#fff" font-size="9">${cl.signals.length}</text>
        </g>`;
      })
      .join("");
    const milSvg = (mapState.milData.countries || [])
      .map((c) => {
        const pt = proj(c.lat, c.lng);
        return `<g class="svg-map-node" data-svg-country="${escapeHtml(c.id)}">
          <rect x="${pt.x - 16}" y="${pt.y - 9}" width="32" height="18" rx="4" fill="#181d24" stroke="#64748b" />
          <text x="${pt.x}" y="${pt.y + 3}" text-anchor="middle" fill="#f1f5f9" font-size="9">${c.id}</text>
        </g>`;
      })
      .join("");
    const navalSvg = (mapState.milData.strategic_assets || [])
      .map((a) => {
        const pt = proj(a.lat, a.lng);
        return `<g class="svg-map-node" data-svg-naval="${escapeHtml(a.id)}">
          <circle cx="${pt.x}" cy="${pt.y}" r="8" fill="#06b6d4" stroke="#083344" stroke-width="1.5" />
          <text x="${pt.x}" y="${pt.y + 3}" text-anchor="middle" fill="#fff" font-size="8">⚓</text>
        </g>`;
      })
      .join("");
    const seismoSvg = (appData?.seismic_events || [])
      .map((ev) => {
        const pt = proj(ev.lat, ev.lng);
        return `<g class="svg-map-node" data-svg-seismic="${escapeHtml(ev.id)}">
          <circle cx="${pt.x}" cy="${pt.y}" r="8" fill="#a855f7" stroke="#3b0764" stroke-width="1.5" />
          <text x="${pt.x}" y="${pt.y + 3}" text-anchor="middle" fill="#fff" font-size="8">M${Math.round(Number(ev.mag || 3))}</text>
        </g>`;
      })
      .join("");
    canvas.innerHTML = `<svg viewBox="0 0 1000 500" class="svg-fallback-map">${zoneSvg}${pinSvg}${milSvg}${navalSvg}${seismoSvg}</svg>`;
    canvas.querySelectorAll("[data-svg-zone]").forEach((g) => {
      g.addEventListener("click", () => {
        mapState.selectedZoneId = g.dataset.svgZone;
        mapState.selectedHotspot = null;
        mapState.selectedAsset = null;
        mapState.selectedSeismic = null;
        setDossierMode("intel");
        renderIntelDossier();
      });
    });
    canvas.querySelectorAll("[data-svg-country]").forEach((g) => {
      g.addEventListener("click", () => {
        mapState.selectedCountryId = g.dataset.svgCountry;
        setDossierMode("military");
        renderMilitaryDossier();
      });
    });
    canvas.querySelectorAll("[data-svg-naval]").forEach((g) => {
      g.addEventListener("click", () => {
        const found = (mapState.milData.strategic_assets || []).find((a) => a.id === g.dataset.svgNaval);
        if (found) {
          mapState.selectedAsset = found;
          mapState.selectedHotspot = null;
          mapState.selectedSeismic = null;
          setDossierMode("intel");
          renderIntelDossier();
        }
      });
    });
    canvas.querySelectorAll("[data-svg-seismic]").forEach((g) => {
      g.addEventListener("click", () => {
        const found = (appData?.seismic_events || []).find((ev) => ev.id === g.dataset.svgSeismic);
        if (found) {
          mapState.selectedSeismic = found;
          mapState.selectedHotspot = null;
          mapState.selectedAsset = null;
          setDossierMode("intel");
          renderIntelDossier();
        }
      });
    });
  }

  function renderIntelDossier() {
    const panel = el("dossier-panel-intel");
    if (!panel || !mapState.milData) return;
    const isKo = getLang() === "ko";
    const appData = getAppData();
    const zones = mapState.milData.flashpoint_zones || [];
    const zone = zones.find((z) => z.id === mapState.selectedZoneId) || zones[0];
    const theaterById = new Map((appData?.theaters || []).map((t) => [t.id, t]));
    const theaterMeta = theaterById.get(zone?.id);

    const hotspot = mapState.selectedHotspot;
    const asset = mapState.selectedAsset;
    const seismic = mapState.selectedSeismic;
    const targetTheaterCode = seismic
      ? seismic.theater
      : asset
        ? asset.theater
        : hotspot
          ? hotspot.theater
          : zone?.theater_code;

    const heading = seismic
      ? `${seismic.category === "nuclear_watch" ? "☢️" : "🫨"} M${Number(seismic.mag || 0).toFixed(1)} · ${isKo && seismic.watch_site_ko ? seismic.watch_site_ko : seismic.watch_site}`
      : asset
        ? `${asset.flag} ${isKo && asset.name_ko ? asset.name_ko : asset.name}`
        : hotspot
          ? isKo && hotspot.place_ko
            ? `📍 ${hotspot.place_ko}`
            : `📍 ${hotspot.place}`
          : isKo && zone?.name_ko
            ? zone.name_ko
            : zone?.name;

    const subBrief = seismic
      ? `${seismic.place} · ${isKo ? "깊이" : "Depth"} ${seismic.depth_km}km${seismic.distance_km != null ? ` · ${isKo ? "감시권 거리" : "Site Dist"} ${seismic.distance_km}km` : ""}`
      : asset
        ? isKo && asset.posture_ko
          ? asset.posture_ko
          : asset.posture
        : hotspot
          ? isKo
            ? `${hotspot.signals.length}건의 실시간 지점 첩보가 포착되었습니다.`
            : `${hotspot.signals.length} verified signals geotagged to this flashpoint.`
          : isKo && zone?.chokepoint_ko
            ? zone.chokepoint_ko
            : zone?.chokepoint;

    const tape = appData?.market_tape || [];
    const tapeMap = new Map(tape.map((q) => [q.symbol, q]));
    const matchingZone = zones.find((z) => z.theater_code === targetTheaterCode) || zone;
    const watchHtml = (matchingZone?.watch_tickers || [])
      .filter((sym) => tapeMap.has(sym))
      .map((sym) => {
        const q = tapeMap.get(sym);
        const priceStr = window.WW3App?.formatMarketPrice ? window.WW3App.formatMarketPrice(q) : `$${q.price}`;
        const sign = q.pct_change >= 0 ? "+" : "";
        return `<span class="watch-ticker-chip"><strong>${escapeHtml(q.symbol)}</strong> ${escapeHtml(priceStr)} <em class="${q.pct_change >= 0 ? "is-up" : "is-down"}">${sign}${Number(q.pct_change).toFixed(2)}%</em></span>`;
      })
      .join("");

    let specialCardHtml = "";
    if (asset) {
      specialCardHtml = `
        <div class="dossier-special-card">
          <div class="dossier-kicker-row">
            <span class="impact-pill HIGH">${escapeHtml(asset.code)}</span>
            <span class="mono-tag">${escapeHtml(asset.hull || "")}</span>
          </div>
          <div class="dossier-special-sub">${isKo ? "공개 첩보(OSINT) 기반 전략 자산 상시 작전 해역" : "Open-source strategic deployment patrol theater"}</div>
        </div>
      `;
    } else if (seismic) {
      const shallowBadge = seismic.is_shallow
        ? `<span class="impact-pill HIGH">${isKo ? "천발 지진(≤10km)" : "SHALLOW (≤10km)"}</span>`
        : `<span class="mono-tag">${escapeHtml(seismic.depth_km)} km</span>`;
      const seismoTitle = `USGS M${Number(seismic.mag || 0).toFixed(1)} · ${seismic.place}`;
      specialCardHtml = `
        <div class="dossier-special-card">
          <div class="dossier-kicker-row">
            ${shallowBadge}
            <span class="mono-tag">${escapeHtml(seismic.time || "")}</span>
          </div>
          <div class="dossier-special-actions">
            <a href="${escapeHtml(typeof seismic.url === "string" && /^https?:\/\//i.test(seismic.url.trim()) ? seismic.url.trim() : "https://earthquake.usgs.gov/")}" target="_blank" rel="noopener noreferrer" class="signal-link">${isKo ? "USGS 공식 원문 보기 ↗" : "Official USGS Report ↗"}</a>
            <button class="discuss-sig-btn" type="button" data-map-cite-title="${escapeHtml(seismoTitle)}" data-map-cite-url="${escapeHtml(seismic.url || "")}" data-map-cite-src="USGS Seismic Monitor" data-map-cite-th="${escapeHtml(seismic.theater || "GLOBAL")}">
              💬 ${isKo ? "커뮤니티 토론" : "Discuss"}
            </button>
          </div>
        </div>
      `;
    }

    const sigs = hotspot
      ? hotspot.signals
      : asset
        ? (appData?.signals || []).filter((s) => {
            const hay = `${s.title || ""} ${s.summary || ""}`.toLowerCase();
            return s.theater === asset.theater || (asset.keywords || []).some((kw) => matchesKeyword(hay, kw));
          })
        : (appData?.signals || []).filter((s) => s.theater === targetTheaterCode || targetTheaterCode === "GLOBAL");
    const displaySigs = (sigs.length ? sigs : appData?.signals || []).slice(0, 6);

    const ft = window.WW3App?.getFlashTelemetry?.();
    const firmsByTh = appData?.physical_sensors?.firms?.by_theater || {};
    const thFirms = firmsByTh[targetTheaterCode];
    const sensorChips = [];
    if (ft?.adsb_mil?.ok) {
      sensorChips.push(
        `<span class="dossier-sensor-chip">✈️ ${isKo ? `군용기 ${ft.adsb_mil.total_military ?? ft.adsb_mil.total_mil ?? 0}대` : `${ft.adsb_mil.total_military ?? ft.adsb_mil.total_mil ?? 0} Mil-Air`}</span>`
      );
    }
    if (targetTheaterCode === "EU-EAST" && ft?.air_raid?.ukraine?.ok) {
      const uaCnt = Number(ft.air_raid.ukraine.active_count || 0);
      sensorChips.push(
        `<span class="dossier-sensor-chip${uaCnt > 0 ? " is-alert" : ""}">🚨 ${isKo ? `우크라 공습경보 ${uaCnt}주` : `UA Sirens ${uaCnt}`}</span>`
      );
    }
    if (targetTheaterCode === "ME-HORMUZ" && ft?.air_raid?.israel?.ok) {
      const ilCnt = Number(ft.air_raid.israel.active_count || 0);
      sensorChips.push(
        `<span class="dossier-sensor-chip${ilCnt > 0 ? " is-alert" : ""}">🚨 ${isKo ? `이스라엘 경보 ${ilCnt}` : `IL Alerts ${ilCnt}`}</span>`
      );
    }
    if (thFirms) {
      sensorChips.push(
        `<span class="dossier-sensor-chip${thFirms.high_frp_count >= 5 ? " is-alert" : ""}">🛰️ ${isKo ? `열원 ${thFirms.count}건(고열 ${thFirms.high_frp_count})` : `FIRMS ${thFirms.count} (${thFirms.high_frp_count} hi)`}</span>`
      );
    }
    const sensorStripHtml = sensorChips.length ? `<div class="dossier-sensor-strip">${sensorChips.join("")}</div>` : "";

    const ac = mapState.selectedAircraft;
    const aircraftCardHtml = ac
      ? `<div class="dossier-special-card">
          <div class="dossier-kicker-row">
            <span class="verify-pill is-confirmed">✈️ ADS-B LIVE</span>
            <span class="mono-tag">${escapeHtml(ac.category || "MIL")}</span>
            <span class="mono-tag">${escapeHtml(ac.theater || "GLOBAL")}</span>
          </div>
          <strong>${escapeHtml(ac.callsign || "MIL")} (${escapeHtml(ac.type || "MIL")})</strong>
          <p class="dossier-brief">${isKo ? `실시간 군용기 트랜스폰더 포착 · 좌표 ${ac.lat}, ${ac.lon}` : `Live military ADS-B track · coords ${ac.lat}, ${ac.lon}`}</p>
        </div>`
      : "";

    const sigListHtml = displaySigs
      .map((s) => {
        const hasUrl = typeof s.url === "string" && /^https?:\/\//i.test(s.url);
        const titleHtml = hasUrl
          ? `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="signal-link">${escapeHtml(s.title)} ↗</a>`
          : escapeHtml(s.title);
        const vst = String(s.verification_status || "").toUpperCase();
        const vconf = Number(s.verification_confidence || 0);
        const vBadge =
          vst === "CONFIRMED"
            ? `<span class="verify-pill is-confirmed">${isKo ? `✓ 확인 ${vconf}%` : `✓ CONF ${vconf}%`}</span>`
            : vst === "CORROBORATED"
              ? `<span class="verify-pill is-corroborated">${isKo ? `✓ 교차 ${vconf}%` : `✓ CORR ${vconf}%`}</span>`
              : vst === "UNVERIFIED_RUMOR"
                ? `<span class="verify-pill is-rumor">${isKo ? `⚠ 미확인` : `⚠ RUMOR`}</span>`
                : "";
        return `
          <div class="dossier-sig-item">
            <div class="dossier-sig-meta">
              ${vBadge}
              <span class="impact-pill ${escapeHtml(s.impact)}">${escapeHtml(s.impact)}</span>
              <span>${escapeHtml(s.source_name)}</span>
              <span class="mono-tag">${escapeHtml(s.channel)}</span>
            </div>
            <div class="dossier-sig-title">${titleHtml}</div>
            <button class="discuss-sig-btn" type="button" data-map-cite-title="${escapeHtml(s.title)}" data-map-cite-url="${escapeHtml(s.url || "")}" data-map-cite-src="${escapeHtml(s.source_name)}" data-map-cite-th="${escapeHtml(s.theater)}">
              💬 ${isKo ? "커뮤니티 토론" : "Discuss"}
            </button>
          </div>
        `;
      })
      .join("");

    panel.innerHTML = `
      <div class="dossier-zone-head">
        <div class="dossier-kicker-row">
          <span class="channel-pill">${escapeHtml(targetTheaterCode || "GLOBAL")}</span>
          ${theaterMeta ? `<span class="mono-tag">${theaterMeta.score.toFixed(1)}% HEAT</span>` : ""}
        </div>
        <h3 class="dossier-title">${escapeHtml(heading)}</h3>
        <p class="dossier-brief">${escapeHtml(subBrief)}</p>
        ${sensorStripHtml}
        ${watchHtml ? `<div class="watch-tickers-row">${watchHtml}</div>` : ""}
      </div>
      ${aircraftCardHtml}
      ${specialCardHtml}
      <div class="dossier-sig-list">
        <div class="dossier-subhead">${isKo ? `실시간 포착 첩보 (${displaySigs.length}건)` : `Live Regional Dispatches (${displaySigs.length})`}</div>
        ${sigListHtml || `<span class="row-desc">No active signals in this filter.</span>`}
      </div>
    `;

    panel.querySelectorAll("[data-map-cite-title]").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.dispatchEvent(
          new CustomEvent("ww3:citesignal", {
            detail: {
              title: btn.dataset.mapCiteTitle || "",
              url: btn.dataset.mapCiteUrl || "",
              source: btn.dataset.mapCiteSrc || "",
              theater: btn.dataset.mapCiteTh || "GLOBAL",
            },
          })
        );
      });
    });
  }

  function formatCompactNum(n) {
    if (n >= 1000000) return `${(n / 1000000).toFixed(2)}M`;
    if (n >= 1000) return `${Math.round(n / 1000).toLocaleString("en-US")}K`;
    return Number(n || 0).toLocaleString("en-US");
  }

  function gradeClass(grade) {
    const g = String(grade || "B").toUpperCase();
    if (g.startsWith("S")) return "is-s";
    if (g.startsWith("A")) return "is-a";
    if (g.startsWith("B")) return "is-b";
    return "is-c";
  }

  function matchesMilFilter(c) {
    const f = mapState.milBlocFilter || "ALL";
    if (f === "NUCLEAR" && !(c.nuclear_warheads > 0)) return false;
    if (f === "NATO" && !/nato/i.test(c.bloc || "")) return false;
    if (f === "EAST_ASIA" && !["KOR", "PRK", "CHN", "JPN", "TWN"].includes(c.id)) return false;
    if (f === "MIDDLE_EAST" && !["ISR", "IRN", "SAU", "TUR"].includes(c.id)) return false;

    const q = String(mapState.milSearch || "").trim().toLowerCase();
    if (!q) return true;
    const unitText = (c.orbat_units || [])
      .map((u) => `${u.name || ""} ${u.name_ko || ""} ${u.base || ""} ${u.base_ko || ""}`)
      .join(" ");
    const hay = `${c.id} ${c.name} ${c.name_ko} ${c.bloc} ${c.bloc_ko} ${unitText}`.toLowerCase();
    return hay.includes(q);
  }

  function renderMilitaryDossier(preserveSearchFocus = false) {
    const panel = el("dossier-panel-military");
    if (!panel || !mapState.milData) return;
    const prevInput = el("mil-search-input");
    const caretPos = preserveSearchFocus && prevInput ? prevInput.selectionStart : null;

    const isKo = getLang() === "ko";
    const countries = mapState.milData.countries || [];
    const byId = new Map(countries.map((c) => [c.id, c]));
    const filteredCountries = countries.filter(matchesMilFilter);
    const a = byId.get(mapState.selectedCountryId) || countries[0];
    const b = byId.get(mapState.compareCountryId) || countries[2];
    if (!a) return;

    const filterChips = [
      ["ALL", isKo ? "전체 18국" : "All 18"],
      ["NUCLEAR", isKo ? "☢️ 핵보유국" : "☢️ Nuclear"],
      ["NATO", "NATO"],
      ["EAST_ASIA", isKo ? "동아시아" : "East Asia"],
      ["MIDDLE_EAST", isKo ? "중동" : "Middle East"],
    ]
      .map(
        ([code, label]) =>
          `<button type="button" class="mil-filter-chip ${mapState.milBlocFilter === code ? "is-active" : ""}" data-mil-filter="${code}">${escapeHtml(label)}</button>`
      )
      .join("");

    const flagPills = filteredCountries.length
      ? filteredCountries
          .map(
            (c) =>
              `<button type="button" class="mil-flag-btn ${c.id === a.id ? "is-active" : ""}" data-mil-pick="${escapeHtml(c.id)}" title="${escapeHtml(isKo ? c.name_ko : c.name)} (GFP #${c.rank})">${c.flag} <span>${escapeHtml(c.id)}</span> <em class="mil-rank-mini">#${c.rank}</em></button>`
          )
          .join("")
      : `<span class="mil-empty-note">${isKo ? "검색 조건에 맞는 국가나 부대가 없습니다." : "No matching countries or units."}</span>`;

    const presetPills = (mapState.milData.preset_matchups || [])
      .map(
        (m) =>
          `<button type="button" class="btn-chip ${mapState.vsMode && a.id === m.a && b.id === m.b ? "is-accent" : ""}" data-mil-vs="${escapeHtml(m.a)}:${escapeHtml(m.b)}">${escapeHtml(isKo && m.label_ko ? m.label_ko : m.label)}</button>`
      )
      .join("");

    let bodyHtml = "";
    if (!mapState.vsMode) {
      const exp = a.combat_exp || { grade: "B", score: 70, label: "Standard", label_ko: "표준 대비", conflicts: [], conflicts_ko: [], summary: "", summary_ko: "" };
      const conflicts = (isKo && exp.conflicts_ko?.length ? exp.conflicts_ko : exp.conflicts) || [];
      const strengths = (isKo && a.strengths_ko?.length ? a.strengths_ko : a.strengths) || [];
      const vulns = (isKo && a.vulnerabilities_ko?.length ? a.vulnerabilities_ko : a.vulnerabilities) || [];
      const weapons = a.signature_weapons || [];
      const units = a.orbat_units || [];

      const stats = [
        [isKo ? "상비군 (Active)" : "Active Troops", formatCompactNum(a.active_personnel)],
        [isKo ? "예비군 (Reserve)" : "Reserve Forces", formatCompactNum(a.reserve_personnel)],
        [isKo ? "국방비 / GDP 비중" : "Budget / % GDP", `$${a.budget_usd_b}B (${a.gdp_defense_pct ?? "--"}%)`],
        [isKo ? "총 항공기 / 전투기" : "Aircraft / Fighters", `${a.aircraft_total.toLocaleString()} / ${a.fighters.toLocaleString()}`],
        [isKo ? "주력 전차 (MBT)" : "Battle Tanks", a.tanks.toLocaleString()],
        [isKo ? "해군 함정 (항모·잠수함)" : "Naval (CV · Sub)", `${a.naval_assets} (${a.carriers} CV · ${a.submarines} Sub)`],
        [isKo ? "보유 핵탄두(추정)" : "Nuclear Warheads", a.nuclear_warheads > 0 ? `☢️ ~${a.nuclear_warheads.toLocaleString()}` : isKo ? "비핵 (0)" : "Non-Nuclear (0)"],
        [isKo ? "병역 제도" : "Service Model", isKo && a.conscription_ko ? a.conscription_ko : a.conscription || "--"],
      ];

      bodyHtml = `
        <div class="mil-profile-card">
          <div class="mil-profile-head">
            <div>
              <div class="mil-meta-badges">
                <span class="mono-tag" title="${isKo ? "Global Firepower 2026 세계 순위 (145개국 중 · 핵 제외)" : "Global Firepower 2026 World Rank (of 145 · conventional only)"}">GFP 2026 #${a.gfp_world_rank || a.rank}</span>
                ${a.gfp_index ? `<span class="mil-pwr-pill">PwrIndx ${Number(a.gfp_index).toFixed(4)}</span>` : ""}
                <span class="mil-bloc-tag">${escapeHtml(isKo ? a.bloc_ko : a.bloc)}</span>
              </div>
              <h3 class="dossier-title">${a.flag} ${escapeHtml(isKo ? a.name_ko : a.name)}</h3>
            </div>
            <button id="btn-toggle-vs" class="btn-chip is-accent" type="button">⚖️ ${isKo ? "1:1 VS 비교" : "1:1 VS Compare"}</button>
          </div>
          <p class="mil-cap-note">${escapeHtml(isKo ? a.key_capabilities_ko : a.key_capabilities)}</p>

          <div class="mil-exp-box">
            <div class="mil-exp-head">
              <div class="mil-exp-title-wrap">
                <span class="mil-grade-badge ${gradeClass(exp.grade)}">${escapeHtml(exp.grade)}</span>
                <div>
                  <div class="mil-section-kicker">${isKo ? "실전·전쟁 경험 지수" : "COMBAT & WAR EXPERIENCE"}</div>
                  <strong class="mil-exp-label">${escapeHtml(isKo && exp.label_ko ? exp.label_ko : exp.label)}</strong>
                </div>
              </div>
              <span class="mil-exp-score">${Number(exp.score || 0)}<small>/100</small></span>
            </div>
            <div class="mil-exp-bar"><span style="width:${Math.min(100, Math.max(0, Number(exp.score || 0)))}%"></span></div>
            <p class="mil-exp-summary">${escapeHtml(isKo && exp.summary_ko ? exp.summary_ko : exp.summary)}</p>
            ${
              conflicts.length
                ? `<div class="mil-conflict-chips">${conflicts.map((cf) => `<span class="mil-conflict-chip">⚔️ ${escapeHtml(cf)}</span>`).join("")}</div>`
                : ""
            }
          </div>

          <div class="mil-doctrine-box">
            <div class="mil-section-kicker">${isKo ? "핵심 군사 독트린" : "MILITARY DOCTRINE"}</div>
            <div class="mil-doctrine-text">${escapeHtml(isKo && a.doctrine_ko ? a.doctrine_ko : a.doctrine || "")}</div>
            ${
              weapons.length
                ? `<div class="mil-weapons-wrap">${weapons.map((w) => `<span class="mil-weapon-tag">${escapeHtml(w)}</span>`).join("")}</div>`
                : ""
            }
            ${
              strengths.length || vulns.length
                ? `<div class="mil-sw-grid">
                    <div class="mil-sw-col is-str">
                      <div class="mil-sw-head">${isKo ? "▲ 핵심 강점" : "▲ Strengths"}</div>
                      <ul>${strengths.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}</ul>
                    </div>
                    <div class="mil-sw-col is-vul">
                      <div class="mil-sw-head">${isKo ? "▼ 구조적 약점" : "▼ Vulnerabilities"}</div>
                      <ul>${vulns.map((v) => `<li>${escapeHtml(v)}</li>`).join("")}</ul>
                    </div>
                  </div>`
                : ""
            }
          </div>

          ${
            a.nuclear_doctrine || a.sustainment
              ? `<div class="mil-sustainment-box">
                  <div class="mil-section-kicker">${isKo ? "핵 교리 레드라인 · 지속전 군수 역량" : "NUCLEAR DOCTRINE & SUSTAINMENT"}</div>
                  ${
                    a.nuclear_doctrine || a.nuclear_doctrine_ko
                      ? `<div class="mil-nuc-redline ${Number(a.nuclear_warheads || 0) > 0 ? "is-nuclear" : ""}">
                          <span class="mil-nuc-tag">${Number(a.nuclear_warheads || 0) > 0 ? (isKo ? "핵 교리" : "NUCLEAR REDLINE") : (isKo ? "핵우산·억제" : "DETERRENCE")}</span>
                          <span class="mil-nuc-desc">${escapeHtml(isKo && a.nuclear_doctrine_ko ? a.nuclear_doctrine_ko : a.nuclear_doctrine || "")}</span>
                        </div>`
                      : ""
                  }
                  ${
                    a.sustainment
                      ? `<div class="mil-sust-grid">
                          <div class="mil-sust-tile">
                            <span class="mil-stat-label">${isKo ? "다층 방공망 (IADS)" : "AIR DEFENSE (IADS)"}</span>
                            <strong class="mil-sust-val">${escapeHtml(isKo && a.sustainment.air_defense_ko ? a.sustainment.air_defense_ko : a.sustainment.air_defense || "—")}</strong>
                          </div>
                          <div class="mil-sust-tile">
                            <span class="mil-stat-label">${isKo ? "탄약·방산 자급도" : "MUNITIONS AUTONOMY"}</span>
                            <strong class="mil-sust-val">${escapeHtml(isKo && a.sustainment.ammo_autonomy_ko ? a.sustainment.ammo_autonomy_ko : a.sustainment.ammo_autonomy || "—")}</strong>
                          </div>
                          <div class="mil-sust-tile">
                            <span class="mil-stat-label">${isKo ? "전략 에너지 비축" : "STRATEGIC ENERGY"}</span>
                            <strong class="mil-sust-val">${escapeHtml(isKo && a.sustainment.energy_ko ? a.sustainment.energy_ko : a.sustainment.energy_days || "—")}</strong>
                          </div>
                        </div>`
                      : ""
                  }
                </div>`
              : ""
          }

          <div class="mil-stats-grid">
            ${stats
              .map(
                ([k, v]) => `
              <div class="mil-stat-tile">
                <span class="mil-stat-label">${escapeHtml(k)}</span>
                <strong class="mil-stat-val">${escapeHtml(v)}</strong>
              </div>
            `
              )
              .join("")}
          </div>

          <div class="mil-orbat-section">
            <div class="mil-orbat-head">
              <span class="mil-section-kicker">${isKo ? `주요 편제 · 부대 배치 (ORBAT · ${units.length}개 거점)` : `ORDER OF BATTLE · KEY UNITS (${units.length})`}</span>
              <span class="mil-orbat-hint">${isKo ? "클릭 시 지도 이동" : "Click to fly on map"}</span>
            </div>
            <div class="mil-orbat-list">
              ${units
                .map((u) => {
                  const bMeta = BRANCH_META[u.branch] || BRANCH_META.army;
                  const isSel = mapState.selectedUnitId === u.id;
                  return `
                    <button type="button" class="mil-orbat-item ${isSel ? "is-selected" : ""}" data-orbat-fly="${escapeHtml(u.id)}">
                      <div class="mil-orbat-item-top">
                        <span class="mil-branch-tag is-${escapeHtml(u.branch || "army")}">${bMeta.glyph} ${escapeHtml(isKo ? u.echelon || bMeta.ko : bMeta.en)}</span>
                        <span class="mil-orbat-base">📍 ${escapeHtml(isKo && u.base_ko ? u.base_ko : u.base)}</span>
                      </div>
                      <strong class="mil-orbat-name">${escapeHtml(isKo && u.name_ko ? u.name_ko : u.name)}</strong>
                      <div class="mil-orbat-role">${escapeHtml(isKo && u.role_ko ? u.role_ko : u.role)}</div>
                      <div class="mil-orbat-equip">${escapeHtml(isKo && u.equipment_ko ? u.equipment_ko : u.equipment)}</div>
                    </button>
                  `;
                })
                .join("")}
            </div>
          </div>

          ${
            Array.isArray(a.official_channels) && a.official_channels.length
              ? `
          <div class="mil-official-section">
            <div class="mil-orbat-head">
              <span class="mil-section-kicker">${isKo ? `🏛️ 공식 국방·안보 채널 (1차 출처 · ${a.official_channels.length})` : `🏛️ OFFICIAL DEFENSE & SECURITY CHANNELS (${a.official_channels.length})`}</span>
              <span class="mil-orbat-hint">${isKo ? "외부 공식 포털" : "Primary portals"}</span>
            </div>
            <div class="mil-official-list">
              ${a.official_channels
                .map((ch) => {
                  const tMap = {
                    tier1: isKo ? "Tier 1 · 공식" : "Tier 1 · Official",
                    tier2: isKo ? "Tier 2 · 전선" : "Tier 2 · Frontline",
                    tier3: isKo ? "Tier 3 · 대조용" : "Tier 3 · Cross-Check",
                  };
                  const tierLabel = tMap[ch.tier] || (isKo ? "공식" : "Official");
                  const safeChUrl = typeof ch.url === "string" && /^https?:\/\//i.test(ch.url.trim()) ? ch.url.trim() : "#";
                  return `
                    <a class="mil-official-card" href="${escapeHtml(safeChUrl)}" target="_blank" rel="noopener noreferrer">
                      <div class="mil-official-top">
                        <strong class="mil-official-name">${escapeHtml(isKo ? ch.name_ko : ch.name_en)} ↗</strong>
                        <span class="mil-official-tier is-${escapeHtml(ch.tier || "tier1")}">${escapeHtml(tierLabel)}</span>
                      </div>
                      <div class="mil-official-role">${escapeHtml(isKo ? ch.role_ko : ch.role_en)}</div>
                    </a>
                  `;
                })
                .join("")}
            </div>
            <p class="mil-official-note">${isKo ? "※ 국방부 공식 발표는 전략적 메시지·심리전이 포함될 수 있으므로 민간 OSINT·금융 시장 반응과 교차 검증하세요." : "※ Official defense statements may reflect strategic messaging; always cross-check with independent OSINT & market pricing."}</p>
          </div>`
              : ""
          }
        </div>
      `;
    } else {
      const optionsFor = (chosenId) =>
        countries
          .map((c) => `<option value="${escapeHtml(c.id)}" ${c.id === chosenId ? "selected" : ""}>${c.flag} ${escapeHtml(isKo ? c.name_ko : c.name)} (#${c.rank})</option>`)
          .join("");
      const expA = Number(a.combat_exp?.score || 0);
      const expB = Number(b.combat_exp?.score || 0);
      const metrics = [
        [isKo ? "실전·전쟁 경험" : "Combat Exp", expA, expB, (x) => `${x}/100`],
        [isKo ? "상비군" : "Active Troops", a.active_personnel, b.active_personnel, formatCompactNum],
        [isKo ? "국방예산 ($B)" : "Budget ($B)", a.budget_usd_b, b.budget_usd_b, (x) => `$${x}B`],
        [isKo ? "전투기" : "Fighters", a.fighters, b.fighters, (x) => x.toLocaleString()],
        [isKo ? "전차 (MBT)" : "Tanks", a.tanks, b.tanks, (x) => x.toLocaleString()],
        [isKo ? "해군 함정" : "Naval Fleet", a.naval_assets, b.naval_assets, (x) => String(x)],
        [isKo ? "잠수함" : "Submarines", a.submarines, b.submarines, (x) => String(x)],
        [isKo ? "핵탄두(추정)" : "Nuclear", a.nuclear_warheads, b.nuclear_warheads, (x) => (x > 0 ? `☢️ ${x.toLocaleString()}` : "0")],
      ];
      bodyHtml = `
        <div class="mil-profile-card">
          <div class="mil-profile-head">
            <strong>⚖️ ${a.flag} ${escapeHtml(a.id)} (#${a.rank}) vs ${b.flag} ${escapeHtml(b.id)} (#${b.rank})</strong>
            <button id="btn-toggle-vs" class="btn-chip" type="button">${isKo ? "단독 보기" : "Single View"}</button>
          </div>
          <div class="mil-vs-selects">
            <select id="mil-select-a" class="select-compact">${optionsFor(a.id)}</select>
            <span class="mono-tag">VS</span>
            <select id="mil-select-b" class="select-compact">${optionsFor(b.id)}</select>
          </div>
          <div class="mil-vs-bars">
            ${metrics
              .map(([label, va, vb, fmt]) => {
                const maxVal = Math.max(1, va, vb);
                const pctA = Math.round((va / maxVal) * 100);
                const pctB = Math.round((vb / maxVal) * 100);
                return `
                  <div class="vs-row">
                    <div class="vs-row-nums">
                      <strong>${escapeHtml(fmt(va))}</strong>
                      <span class="vs-row-label">${escapeHtml(label)}</span>
                      <strong>${escapeHtml(fmt(vb))}</strong>
                    </div>
                    <div class="vs-bar-split">
                      <div class="vs-side-left"><span style="width:${pctA}%"></span></div>
                      <div class="vs-side-right"><span style="width:${pctB}%"></span></div>
                    </div>
                  </div>
                `;
              })
              .join("")}
          </div>
          <div class="mil-vs-notes">
            <div><strong>${a.flag} ${escapeHtml(isKo ? a.name_ko : a.name)} (${escapeHtml(a.combat_exp?.grade || "B")}):</strong> ${escapeHtml(isKo ? a.doctrine_ko || a.key_capabilities_ko : a.doctrine || a.key_capabilities)}</div>
            <div><strong>${b.flag} ${escapeHtml(isKo ? b.name_ko : b.name)} (${escapeHtml(b.combat_exp?.grade || "B")}):</strong> ${escapeHtml(isKo ? b.doctrine_ko || b.key_capabilities_ko : b.doctrine || b.key_capabilities)}</div>
          </div>
        </div>
      `;
    }

    panel.innerHTML = `
      <div class="mil-search-bar">
        <input id="mil-search-input" type="search" class="mil-search-input" value="${escapeHtml(mapState.milSearch || "")}" placeholder="${isKo ? "국가, 군단·사단·함대, 기지 검색 (예: 7기동군단, 요코스카)" : "Search country, corps, fleet, base..."}" aria-label="Search military forces" />
      </div>
      <div class="mil-filter-row">${filterChips}</div>
      <div class="mil-picker-strip">${flagPills}</div>
      <div class="mil-presets-row">${presetPills}</div>
      ${bodyHtml}
      <p class="prep-disclosure">${escapeHtml(isKo ? mapState.milData.source_note_ko : mapState.milData.source_note)}</p>
    `;

    const bindMilPickers = (rootEl) => {
      if (!rootEl) return;
      rootEl.querySelectorAll("[data-mil-pick]").forEach((btn) => {
        btn.addEventListener("click", () => {
          mapState.selectedCountryId = btn.dataset.milPick;
          mapState.selectedUnitId = null;
          renderMilitaryDossier();
          renderMapMarkers();
          const picked = byId.get(mapState.selectedCountryId);
          if (picked && mapState.leafletMap) {
            mapState.leafletMap.flyTo([picked.lat, picked.lng], Math.max(4, mapState.leafletMap.getZoom()), { duration: 0.7 });
          }
        });
      });
    };

    const searchEl = el("mil-search-input");
    if (searchEl) {
      if (preserveSearchFocus) {
        searchEl.focus();
        if (caretPos != null) searchEl.setSelectionRange(caretPos, caretPos);
      }
      searchEl.addEventListener("input", (e) => {
        mapState.milSearch = e.target.value;
        window.clearTimeout(searchTimers.mil);
        searchTimers.mil = window.setTimeout(() => {
          const strip = panel.querySelector(".mil-picker-strip");
          if (!strip) return;
          const nextFiltered = countries.filter(matchesMilFilter);
          strip.innerHTML = nextFiltered.length
            ? nextFiltered
                .map(
                  (c) =>
                    `<button type="button" class="mil-flag-btn ${c.id === mapState.selectedCountryId ? "is-active" : ""}" data-mil-pick="${escapeHtml(c.id)}" title="${escapeHtml(isKo ? c.name_ko : c.name)} (GFP #${c.rank})">${c.flag} <span>${escapeHtml(c.id)}</span> <em class="mil-rank-mini">#${c.rank}</em></button>`
                )
                .join("")
            : `<span class="mil-empty-note">${isKo ? "검색 조건에 맞는 국가나 부대가 없습니다." : "No matching countries or units."}</span>`;
          bindMilPickers(strip);
        }, 120);
      });
    }

    panel.querySelectorAll("[data-mil-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mapState.milBlocFilter = btn.dataset.milFilter || "ALL";
        renderMilitaryDossier();
      });
    });

    bindMilPickers(panel.querySelector(".mil-picker-strip"));

    panel.querySelectorAll("[data-orbat-fly]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const uid = btn.dataset.orbatFly;
        const unit = (a.orbat_units || []).find((u) => u.id === uid);
        if (!unit) return;
        mapState.selectedUnitId = unit.id;
        if (!mapState.layersVisible.orbat) {
          mapState.layersVisible.orbat = true;
          const chk = document.querySelector('[data-map-layer="orbat"]');
          if (chk) chk.checked = true;
        }
        if (mapState.leafletMap && mapState.orbatLayer && !mapState.leafletMap.hasLayer(mapState.orbatLayer)) {
          mapState.orbatLayer.addTo(mapState.leafletMap);
        }
        renderMilitaryDossier();
        if (mapState.leafletMap) {
          mapState.leafletMap.once("moveend", () => {
            renderOrbatLayer({ openSelectedPopup: true });
          });
          mapState.leafletMap.flyTo([unit.lat, unit.lng], 6, { duration: 0.75 });
        } else {
          renderOrbatLayer({ openSelectedPopup: true });
        }
        const note = el("map-status-note");
        if (note) note.textContent = `${a.flag} ${isKo && unit.name_ko ? unit.name_ko : unit.name} · ${isKo && unit.base_ko ? unit.base_ko : unit.base}`;
      });
    });

    panel.querySelectorAll("[data-mil-vs]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const [idA, idB] = String(btn.dataset.milVs || "").split(":");
        if (idA && idB) {
          mapState.selectedCountryId = idA;
          mapState.compareCountryId = idB;
          mapState.vsMode = true;
          renderMilitaryDossier();
          renderMapMarkers();
        }
      });
    });

    el("btn-toggle-vs")?.addEventListener("click", () => {
      mapState.vsMode = !mapState.vsMode;
      renderMilitaryDossier();
      renderMapMarkers();
    });
    el("mil-select-a")?.addEventListener("change", (e) => {
      mapState.selectedCountryId = e.target.value;
      mapState.selectedUnitId = null;
      renderMilitaryDossier();
      renderMapMarkers();
    });
    el("mil-select-b")?.addEventListener("change", (e) => {
      mapState.compareCountryId = e.target.value;
      renderMilitaryDossier();
      renderMapMarkers();
    });
  }

  function matchesRankFilter(c) {
    const f = mapState.rankFilter || "ALL";
    if (f === "NUCLEAR" && !(c.nuclear_warheads > 0)) return false;
    if (f === "NATO" && !/nato/i.test(c.bloc || "")) return false;
    if (f === "EAST_ASIA" && !["KOR", "PRK", "CHN", "JPN", "TWN"].includes(c.id)) return false;
    if (f === "MIDDLE_EAST" && !["ISR", "IRN", "SAU", "TUR"].includes(c.id)) return false;
    if (f === "FRONTLINE" && !(Number(c.combat_exp?.score || 0) >= 85 || ["UKR", "ISR", "RUS", "KOR", "PRK", "TWN", "IRN"].includes(c.id))) {
      return false;
    }
    const q = String(mapState.rankSearch || "").trim().toLowerCase();
    if (!q) return true;
    const hay = `${c.id} ${c.name} ${c.name_ko} ${c.bloc} ${c.bloc_ko} ${c.combat_exp?.label || ""} ${c.combat_exp?.label_ko || ""}`.toLowerCase();
    return hay.includes(q);
  }

  function sortRankingCountries(list) {
    const mode = mapState.rankSort || "rank";
    return [...list].sort((a, b) => {
      const gfpDiff = Number(a.gfp_index || 99) - Number(b.gfp_index || 99);
      if (mode === "exp") return Number(b.combat_exp?.score || 0) - Number(a.combat_exp?.score || 0) || gfpDiff;
      if (mode === "budget") return Number(b.budget_usd_b || 0) - Number(a.budget_usd_b || 0) || gfpDiff;
      if (mode === "nuclear") return Number(b.nuclear_warheads || 0) - Number(a.nuclear_warheads || 0) || Number(b.nuclear_deployed || 0) - Number(a.nuclear_deployed || 0) || gfpDiff;
      if (mode === "active") return Number(b.active_personnel || 0) - Number(a.active_personnel || 0) || gfpDiff;
      if (mode === "gdp") return Number(b.gdp_defense_pct || 0) - Number(a.gdp_defense_pct || 0) || gfpDiff;
      return gfpDiff || Number(a.gfp_world_rank || a.rank || 99) - Number(b.gfp_world_rank || b.rank || 99);
    });
  }

  function buildRankingRowsHtml(filtered, isKo) {
    if (!filtered.length) {
      return `<tr><td colspan="8" class="mil-rank-empty">${isKo ? "조건에 맞는 국가가 없습니다." : "No countries match your filter."}</td></tr>`;
    }
    return filtered
      .map((c) => {
        const exp = c.combat_exp || { grade: "B", score: 70, label: "Standard", label_ko: "표준" };
        const isSel = c.id === mapState.selectedCountryId;
        const unitCount = (c.orbat_units || []).length;
        const worldRank = c.gfp_world_rank || c.rank;
        const budgetNum = Number(c.budget_usd_b || 0);
        const budgetStr = budgetNum >= 100 || Number.isInteger(budgetNum) ? `$${Math.round(budgetNum).toLocaleString()}B` : `$${budgetNum.toFixed(1)}B`;
        const estTag = c.budget_is_estimate ? (isKo ? " · 추정" : " · Est.") : "";
        const expTooltip = isKo
          ? "자체 평가 점수(공식 외부 지수 아님): 최근 10년 교전 빈도 · 정규전 강도 · 다영역 합동작전 · 방공/드론 실전 누적"
          : "Editorial rubric (not an external index): recent 10y combat intensity, conventional warfare, joint ops & air-defense/drone combat";
        const depCount = Number(c.nuclear_deployed || 0);
        const nukeSub = c.nuclear_warheads > 0
          ? (depCount > 0
              ? (isKo ? `배치 ${depCount.toLocaleString()}` : `Dep. ${depCount.toLocaleString()}`)
              : (isKo ? "비축·미배치" : "Stored"))
          : "";
        return `
          <tr class="mil-rank-row ${isSel ? "is-selected" : ""}" data-rank-country="${escapeHtml(c.id)}">
            <td class="mil-rank-num-cell" title="${isKo ? `GFP 2026 세계 #${worldRank} (145개국 중 · 핵 제외)` : `GFP 2026 World #${worldRank} of 145 (conventional only)`}">
              <strong class="mil-rank-pos">#${worldRank}</strong>
              <span class="mil-rank-sub">${c.gfp_index ? Number(c.gfp_index).toFixed(4) : "--"}</span>
            </td>
            <td class="mil-rank-country-cell">
              <button type="button" class="mil-rank-country-btn" data-rank-open="${escapeHtml(c.id)}">
                <span class="mil-rank-flag">${c.flag}</span>
                <span>
                  <strong>${escapeHtml(isKo ? c.name_ko : c.name)}</strong>
                  <small>${escapeHtml(isKo ? c.bloc_ko : c.bloc)}</small>
                </span>
              </button>
            </td>
            <td class="mil-rank-exp-cell" title="${escapeHtml(expTooltip)}">
              <div class="mil-rank-exp-top">
                <span class="mil-grade-badge is-sm ${gradeClass(exp.grade)}">${escapeHtml(exp.grade)}</span>
                <div class="mil-rank-exp-meta">
                  <strong>${Number(exp.score || 0)}/100</strong>
                  <span>${escapeHtml(isKo && exp.label_ko ? exp.label_ko : exp.label)}</span>
                </div>
              </div>
              <div class="mil-exp-bar"><span style="width:${Math.min(100, Math.max(0, Number(exp.score || 0)))}%"></span></div>
            </td>
            <td class="mil-rank-mono-cell">
              <strong>${escapeHtml(formatCompactNum(c.active_personnel))}</strong>
              <span class="mil-rank-sub">${isKo ? "예비" : "Res"} ${escapeHtml(formatCompactNum(c.reserve_personnel))}</span>
            </td>
            <td class="mil-rank-mono-cell" title="${isKo ? "SIPRI 2025 국방비(2026.04 발표) 기준" : "SIPRI Military Expenditure 2025 (Apr 2026)"}">
              <strong>${budgetStr}</strong>
              <span class="mil-rank-sub">GDP ${c.gdp_defense_pct ?? "--"}%${estTag}</span>
            </td>
            <td class="mil-rank-mono-cell" title="${isKo ? "SIPRI/FAS 2026.01 기준: 총 보유량(퇴역 포함) 및 실전 배치 수량" : "SIPRI/FAS Jan 2026: Total inventory & deployed warheads"}">
              ${
                c.nuclear_warheads > 0
                  ? `<span class="mil-nuke-pill">☢️ ~${Number(c.nuclear_warheads).toLocaleString()}</span><span class="mil-rank-sub">${nukeSub}</span>`
                  : `<span class="mil-rank-sub">${isKo ? "비핵" : "None"}</span>`
              }
            </td>
            <td class="mil-rank-mono-cell">
              <span class="mil-orbat-count-pill">${unitCount}${isKo ? "개 거점" : " units"}</span>
            </td>
            <td class="mil-rank-actions-cell">
              <div class="mil-rank-actions">
                <button type="button" class="btn-chip" data-rank-open="${escapeHtml(c.id)}">${isKo ? "도시에" : "Dossier"}</button>
                <button type="button" class="btn-chip is-accent" data-rank-vs="${escapeHtml(c.id)}">VS</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function renderRankingTable(preserveSearchFocus = false) {
    const section = el("mil-ranking-section");
    if (!section || !mapState.milData) return;

    const prevInput = el("mil-rank-search");
    const caretPos = preserveSearchFocus && prevInput ? prevInput.selectionStart : null;
    const isKo = getLang() === "ko";
    const allCountries = mapState.milData.countries || [];
    const filtered = sortRankingCountries(allCountries.filter(matchesRankFilter));

    const filterDefs = [
      ["ALL", isKo ? "전체 18국" : "All 18"],
      ["NUCLEAR", isKo ? "☢️ 핵보유국" : "☢️ Nuclear"],
      ["NATO", "NATO"],
      ["EAST_ASIA", isKo ? "동아시아" : "East Asia"],
      ["MIDDLE_EAST", isKo ? "중동" : "Middle East"],
      ["FRONTLINE", isKo ? "⚔️ 전시·최전선" : "⚔️ Frontline"],
    ];

    const sortDefs = [
      ["rank", isKo ? "GFP 순위" : "GFP Rank"],
      ["exp", isKo ? "실전 경험" : "Combat Exp"],
      ["budget", isKo ? "국방 예산" : "Budget"],
      ["nuclear", isKo ? "핵탄두" : "Nuclear"],
      ["active", isKo ? "상비군" : "Active"],
      ["gdp", isKo ? "GDP 비중" : "% GDP"],
    ];

    const rowsHtml = buildRankingRowsHtml(filtered, isKo);

    section.innerHTML = `
      <div class="section-head">
        <div>
          <h2 class="section-title">${isKo ? "글로벌 18개국 군사력 · 실전 경험 랭킹 매트릭스" : "Global 18-Nation Military Power & Combat Experience Matrix"}</h2>
          <span class="section-hint">${isKo ? "GFP 2026(핵 제외 재래식 세계 순위) · SIPRI 2025 국방비(2026.04) · SIPRI/FAS 2026.01 핵탄두 기준 — 실전 경험은 자체 평가 점수입니다" : "GFP 2026 (conventional world rank, excludes nukes) · SIPRI 2025 Spending (Apr 2026) · SIPRI/FAS Jan 2026 Nukes — Combat Experience is editorial"}</span>
        </div>
        <span id="mil-rank-count" class="mono-tag">${filtered.length} / ${allCountries.length} ${isKo ? "개국 표시" : "Nations"}</span>
      </div>

      <div class="mil-rank-toolbar">
        <div class="mil-rank-filters" role="group" aria-label="Filter nations">
          ${filterDefs
            .map(
              ([code, label]) =>
                `<button type="button" class="mil-filter-chip ${mapState.rankFilter === code ? "is-active" : ""}" data-rank-filter="${code}">${escapeHtml(label)}</button>`
            )
            .join("")}
        </div>
        <div class="mil-rank-controls-right">
          <div class="filter-group" role="group" aria-label="Sort nations">
            ${sortDefs
              .map(
                ([code, label]) =>
                  `<button type="button" class="filter-btn ${mapState.rankSort === code ? "is-active" : ""}" data-rank-sort="${code}">${escapeHtml(label)}</button>`
              )
              .join("")}
          </div>
          <input id="mil-rank-search" type="search" class="search-input mil-rank-search" value="${escapeHtml(mapState.rankSearch || "")}" placeholder="${isKo ? "국가명·진영 검색..." : "Search nation or bloc..."}" aria-label="Search military ranking table" />
        </div>
      </div>

      <div class="mil-rank-table-wrap">
        <table class="mil-rank-table">
          <thead>
            <tr>
              <th title="${isKo ? "Global Firepower 2026 세계 순위(145국) · 낮을수록 강함 · 핵무기 제외" : "Global Firepower 2026 World Rank (145 nations · lower PwrIndx = stronger · excludes nukes)"}">GFP 2026</th>
              <th>${isKo ? "국가 / 진영" : "Nation / Bloc"}</th>
              <th title="${isKo ? "자체 평가 루브릭(공식 외부 지수 아님): 최근 10년 실전·정규전·합동작전·드론/방공 실전 반영" : "Editorial rubric (not an external index): recent 10y combat intensity, conventional warfare & joint ops"}">${isKo ? "실전 경험 (자체)" : "Combat Exp (Est.)"}</th>
              <th>${isKo ? "상비군 / 예비군" : "Active / Reserve"}</th>
              <th title="${isKo ? "SIPRI 2025 국방비(2026년 4월 발표) 기준" : "SIPRI Military Expenditure 2025 (Apr 2026)"}">${isKo ? "국방비 · SIPRI 25" : "Budget · SIPRI 25"}</th>
              <th title="${isKo ? "SIPRI/FAS 2026년 1월 기준 총 보유량 및 실전 배치 수량" : "SIPRI/FAS Jan 2026 total inventory & deployed warheads"}">${isKo ? "핵탄두 · FAS 26" : "Nukes · FAS 26"}</th>
              <th>ORBAT</th>
              <th>${isKo ? "상세 · 비교" : "Actions"}</th>
            </tr>
          </thead>
          <tbody id="mil-rank-tbody">${rowsHtml}</tbody>
        </table>
      </div>
    `;

    const scrollToWorkspace = () => {
      document.querySelector("#tab-map .map-workspace")?.scrollIntoView({ behavior: "smooth", block: "start" });
    };

    const bindRankRowHandlers = (rootEl) => {
      if (!rootEl) return;
      rootEl.querySelectorAll("[data-rank-open]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const cid = btn.dataset.rankOpen;
          const target = allCountries.find((c) => c.id === cid);
          if (!target) return;
          mapState.selectedCountryId = cid;
          mapState.selectedUnitId = null;
          mapState.vsMode = false;
          setDossierMode("military");
          renderMilitaryDossier();
          renderMapMarkers();
          renderRankingTable();
          if (mapState.leafletMap) {
            mapState.leafletMap.flyTo([target.lat, target.lng], 5, { duration: 0.75 });
          }
          const note = el("map-status-note");
          if (note) note.textContent = `${target.flag} ${isKo ? target.name_ko : target.name} · GFP #${target.rank}`;
          scrollToWorkspace();
        });
      });

      rootEl.querySelectorAll("[data-rank-vs]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const cid = btn.dataset.rankVs;
          if (!cid) return;
          if (cid !== mapState.selectedCountryId) {
            mapState.compareCountryId = cid;
          }
          mapState.vsMode = true;
          setDossierMode("military");
          renderMilitaryDossier();
          renderMapMarkers();
          scrollToWorkspace();
        });
      });
    };

    const searchInput = el("mil-rank-search");
    if (searchInput) {
      if (preserveSearchFocus) {
        searchInput.focus();
        if (caretPos != null) searchInput.setSelectionRange(caretPos, caretPos);
      }
      searchInput.addEventListener("input", (e) => {
        mapState.rankSearch = e.target.value;
        window.clearTimeout(searchTimers.rank);
        searchTimers.rank = window.setTimeout(() => {
          const tbody = el("mil-rank-tbody");
          if (!tbody) return;
          const nextFiltered = sortRankingCountries(allCountries.filter(matchesRankFilter));
          const countEl = el("mil-rank-count");
          if (countEl) countEl.textContent = `${nextFiltered.length} / ${allCountries.length} ${isKo ? "개국 표시" : "Nations"}`;
          tbody.innerHTML = buildRankingRowsHtml(nextFiltered, isKo);
          bindRankRowHandlers(tbody);
        }, 120);
      });
    }

    section.querySelectorAll("[data-rank-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mapState.rankFilter = btn.dataset.rankFilter || "ALL";
        renderRankingTable();
      });
    });

    section.querySelectorAll("[data-rank-sort]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mapState.rankSort = btn.dataset.rankSort || "rank";
        renderRankingTable();
      });
    });

    bindRankRowHandlers(el("mil-rank-tbody"));
  }

  /* ═══════════════════════════════════════════════════════════════
     WEAPON & ASYMMETRIC RANGE RING VISUALIZER (PHASE 1)
     Geodesic Great-Circle projection + flight time + exposed assets
     ═══════════════════════════════════════════════════════════════ */
  const EARTH_RADIUS_KM = 6371.0088;

  function toRad(deg) {
    return (deg * Math.PI) / 180;
  }

  function toDeg(rad) {
    return (rad * 180) / Math.PI;
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function destinationPoint(lat, lng, bearingDeg, distanceKm) {
    const phi1 = toRad(lat);
    const lam1 = toRad(lng);
    const theta = toRad(bearingDeg);
    const delta = Math.min(distanceKm, 19800) / EARTH_RADIUS_KM;

    const sinPhi1 = Math.sin(phi1);
    const cosPhi1 = Math.cos(phi1);
    const sinDelta = Math.sin(delta);
    const cosDelta = Math.cos(delta);

    const sinPhi2 = sinPhi1 * cosDelta + cosPhi1 * sinDelta * Math.cos(theta);
    const phi2 = Math.asin(Math.max(-1, Math.min(1, sinPhi2)));
    const y = Math.sin(theta) * sinDelta * cosPhi1;
    const x = cosDelta - sinPhi1 * sinPhi2;
    let lam2 = lam1 + Math.atan2(y, x);
    let lng2 = ((toDeg(lam2) + 540) % 360) - 180;
    return [toDeg(phi2), lng2];
  }

  function buildGeodesicRing(lat, lng, rangeKm, steps = 128) {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const bearing = (i / steps) * 360;
      pts.push(destinationPoint(lat, lng, bearing, rangeKm));
    }
    const segments = [];
    let current = [pts[0]];
    let crossedAntimeridian = false;

    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const diff = curr[1] - prev[1];
      if (Math.abs(diff) > 180) {
        crossedAntimeridian = true;
        const edgeLng = diff > 0 ? -180 : 180;
        const adjCurrLng = diff > 0 ? curr[1] - 360 : curr[1] + 360;
        const denom = adjCurrLng - prev[1];
        const t = denom !== 0 ? (edgeLng - prev[1]) / denom : 0.5;
        const midLat = prev[0] + t * (curr[0] - prev[0]);
        current.push([midLat, edgeLng]);
        if (current.length >= 2) segments.push(current);
        current = [[midLat, -edgeLng], curr];
      } else {
        current.push(curr);
      }
    }
    if (current.length >= 2) segments.push(current);
    return { points: pts, segments, crossedAntimeridian };
  }

  function formatSpeedLabel(speedMach) {
    const ko = getLang() === "ko";
    const mach = Number(speedMach) || 0;
    if (mach >= 1000) return ko ? "광속(레이저)" : "Light Speed (Laser)";
    return ko ? `마하 ${mach}` : `Mach ${mach}`;
  }

  function formatSpeedShort(speedMach) {
    const ko = getLang() === "ko";
    const mach = Number(speedMach) || 0;
    if (mach >= 1000) return ko ? "광속" : "DEW";
    return `M${mach}`;
  }

  function estimateFlightLabel(distanceKm, speedMach) {
    const ko = getLang() === "ko";
    const mach = Number(speedMach) || 1;
    if (mach >= 1000) return ko ? "즉시 (광속)" : "Instant (Light)";
    // Apply realistic average-speed factor for ballistic boost/apogee/terminal trajectories
    const avgFactor = mach >= 5 ? 0.68 : 0.92;
    const kmPerMin = mach * 1225 * avgFactor / 60;
    const mins = Math.max(1, Math.round(distanceKm / Math.max(1, kmPerMin)));
    if (mins >= 60) {
      const hrs = Math.floor(mins / 60);
      const rem = mins % 60;
      if (ko) return rem > 0 ? `약 ${hrs}시간 ${rem}분` : `약 ${hrs}시간`;
      return rem > 0 ? `~${hrs}h ${rem}m` : `~${hrs}h`;
    }
    return ko ? `약 ${mins}분` : `~${mins}m`;
  }

  function getWeaponMeta(weapon) {
    const cats = mapState.weaponsData?.categories || {};
    const nations = mapState.weaponsData?.nations || [];
    const cat = cats[weapon.category] || { label: weapon.category, short: weapon.category, color: "#d93829", role: weapon.role };
    const nation = nations.find((n) => n.code === weapon.country) || { code: weapon.country, name: weapon.country, flag: "🌐" };
    return { cat, nation };
  }

  function getEffectiveOrigin(weapon) {
    const ko = getLang() === "ko";
    const custom = mapState.customOrigins?.[weapon.id];
    if (custom) {
      const latLabel = `${Math.abs(custom.lat).toFixed(2)}°${custom.lat >= 0 ? "N" : "S"}`;
      const lngLabel = `${Math.abs(custom.lng).toFixed(2)}°${custom.lng >= 0 ? "E" : "W"}`;
      return {
        name: ko ? `이동식 원점 (${latLabel}, ${lngLabel})` : `Mobile Origin (${latLabel}, ${lngLabel})`,
        lat: custom.lat,
        lng: custom.lng,
        isCustom: true,
      };
    }
    return {
      name: weapon.origin?.name || "",
      lat: weapon.origin?.lat ?? 0,
      lng: weapon.origin?.lng ?? 0,
      isCustom: false,
    };
  }

  function formatUsdCompact(amount) {
    const n = Number(amount) || 0;
    if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
    if (n >= 1e6) return `$${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2)}M`;
    if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
    return `$${Math.round(n)}`;
  }

  function setRelocateMode(weaponId) {
    mapState.relocatingWeaponId = mapState.relocatingWeaponId === weaponId ? null : weaponId;
    const canvas = el("world-map-canvas");
    if (canvas) canvas.classList.toggle("is-relocating", Boolean(mapState.relocatingWeaponId));
    renderRelocateHud();
    renderWeaponRangePanel();
  }

  function findCoveredTargets(weapon) {
    const targets = mapState.weaponsData?.strategic_targets || [];
    const origin = getEffectiveOrigin(weapon);
    if (!origin) return [];
    const isDefense = weapon.role === "defense";
    const hits = [];
    for (const tgt of targets) {
      const dist = haversineKm(origin.lat, origin.lng, tgt.lat, tgt.lng);
      if (dist <= weapon.range_km) {
        if (!isDefense && !origin.isCustom && tgt.country === weapon.country && dist < 80) continue;
        hits.push({
          target: tgt,
          distanceKm: Math.round(dist),
          flightLabel: estimateFlightLabel(dist, weapon.speed_mach),
        });
      }
    }
    hits.sort((a, b) => a.distanceKm - b.distanceKm);
    return hits;
  }

  function renderWeaponRangeLayer() {
    if (!mapState.weaponRangeLayer || !mapState.leafletMap) return;
    mapState.weaponRangeLayer.clearLayers();
    if (!mapState.layersVisible.weaponRange || !mapState.weaponsData) return;

    const L = window.L;
    const weaponsById = new Map((mapState.weaponsData.weapons || []).map((w) => [w.id, w]));
    const highlightedTargets = new Map();

    for (const wid of mapState.activeWeaponIds) {
      const w = weaponsById.get(wid);
      if (!w || !w.origin) continue;
      const effOrigin = getEffectiveOrigin(w);
      const { cat, nation } = getWeaponMeta(w);
      const isDefense = w.role === "defense";
      const color = cat.color;
      const ring = buildGeodesicRing(effOrigin.lat, effOrigin.lng, w.range_km, 128);

      const strokeOpts = {
        color,
        weight: isDefense ? 2.2 : 2.0,
        opacity: isDefense ? 0.9 : 0.88,
        dashArray: isDefense ? null : "7 5",
        interactive: false,
      };

      if (!ring.crossedAntimeridian && w.range_km < 9000) {
        L.polygon(ring.points, {
          ...strokeOpts,
          fillColor: color,
          fillOpacity: isDefense ? 0.13 : 0.08,
        }).addTo(mapState.weaponRangeLayer);
      } else {
        for (const seg of ring.segments) {
          L.polyline(seg, strokeOpts).addTo(mapState.weaponRangeLayer);
        }
      }

      // Secondary tactical ring: outer radar detection (defense) or inner heavy-warhead range (offense)
      if (mapState.showDualRings && w.secondary_ring?.range_km) {
        const sr = w.secondary_ring;
        const isRadar = sr.type === "radar";
        const secRing = buildGeodesicRing(effOrigin.lat, effOrigin.lng, sr.range_km, 112);
        const secStroke = {
          color: isRadar ? "#38bdf8" : color,
          weight: isRadar ? 1.5 : 1.6,
          opacity: isRadar ? 0.68 : 0.78,
          dashArray: isRadar ? "3 6" : "4 4",
          interactive: false,
        };
        if (!secRing.crossedAntimeridian && sr.range_km < 9000) {
          L.polygon(secRing.points, {
            ...secStroke,
            fillColor: secStroke.color,
            fillOpacity: isRadar ? 0.035 : 0.1,
          }).addTo(mapState.weaponRangeLayer);
        } else {
          for (const seg of secRing.segments) {
            L.polyline(seg, secStroke).addTo(mapState.weaponRangeLayer);
          }
        }
        // Place a subtle north-edge label pill on the secondary ring
        const northPt = destinationPoint(effOrigin.lat, effOrigin.lng, 0, sr.range_km);
        L.marker(northPt, {
          interactive: false,
          icon: L.divIcon({
            className: "wr-sec-ring-lbl-wrap",
            html: `<span class="wr-sec-ring-lbl ${isRadar ? "is-radar" : "is-heavy"}">${isRadar ? "📡" : "💥"} ${escapeHtml(sr.label)}</span>`,
            iconSize: null,
            iconAnchor: [0, 0],
          }),
          zIndexOffset: 480,
        }).addTo(mapState.weaponRangeLayer);
      }

      // Draggable origin launch/battery marker (What-If TEL mode)
      const badgeHtml = `
        <div class="wr-map-pin ${isDefense ? "is-defense" : "is-offense"} ${effOrigin.isCustom ? "is-relocated" : ""}" style="--wr-accent:${color}" title="드래그하여 발사·배치 원점 이동">
          <span class="wr-map-pin-grip" aria-hidden="true">✥</span>
          <span class="wr-map-pin-flag">${nation.flag}</span>
          <span class="wr-map-pin-name">${escapeHtml(w.name.split("(")[0].trim())}</span>
          <span class="wr-map-pin-km">${Number(w.range_km).toLocaleString()}km</span>
        </div>
      `;
      const originMarker = L.marker([effOrigin.lat, effOrigin.lng], {
        draggable: true,
        icon: L.divIcon({
          className: "wr-map-pin-wrap",
          html: badgeHtml,
          iconSize: null,
          iconAnchor: [0, 0],
        }),
        zIndexOffset: 620,
      });

      originMarker.on("dragend", (ev) => {
        const pos = ev.target.getLatLng();
        mapState.customOrigins[w.id] = {
          lat: Number(pos.lat.toFixed(4)),
          lng: Number(pos.lng.toFixed(4)),
        };
        if (mapState.relocatingWeaponId === w.id) {
          setRelocateMode(null);
        }
        renderWeaponRangeLayer();
        renderWeaponRangePanel();
      });

      const covered = findCoveredTargets(w);
      const popupTargets = covered.slice(0, 4).map((c) =>
        `<li><strong>${escapeHtml(c.target.name)}</strong> · ${c.distanceKm.toLocaleString()}km (${c.flightLabel})</li>`
      ).join("");

      const koPop = getLang() === "ko";
      originMarker.bindPopup(`
        <div class="wr-popup">
          <div class="wr-popup-head">
            <span>${nation.flag} ${escapeHtml(nation.name)}</span>
            <span class="wr-popup-tag" style="background:${color}">${escapeHtml(cat.label)}</span>
          </div>
          <div class="wr-popup-title">${escapeHtml(w.name)}</div>
          <div class="wr-popup-specs">
            <span>${koPop ? "사거리" : "Range"} <strong>${Number(w.range_km).toLocaleString()} km</strong></span>
            <span>${koPop ? "속도" : "Speed"} <strong>${formatSpeedLabel(w.speed_mach)}</strong></span>
            ${w.unit_cost_usd ? `<span>${koPop ? "단가" : "Unit Cost"} <strong>${formatUsdCompact(w.unit_cost_usd)}</strong></span>` : ""}
          </div>
          <div class="wr-popup-origin">${koPop ? "원점" : "Origin"}: ${escapeHtml(effOrigin.name)}${effOrigin.isCustom ? (koPop ? " (사용자 이동됨)" : " (Custom)") : ""}</div>
          <p class="wr-popup-desc">${escapeHtml(w.summary)}</p>
          ${popupTargets ? `<div class="wr-popup-targets-lbl">${isDefense ? (koPop ? "방공 우산 커버 거점" : "Covered Air-Defense Hubs") : (koPop ? "사정권 내 전략 거점" : "Strategic Targets in Range")}</div><ul class="wr-popup-targets">${popupTargets}</ul>` : ""}
          <button type="button" class="wr-popup-dossier-btn" data-popup-dossier="${escapeHtml(w.id)}">📋 ${koPop ? "상세 제원 · 천적 무기 보기" : "View Specs & Counter-Systems"}</button>
          <div class="wr-popup-src">${koPop ? "출처" : "Source"}: ${escapeHtml(w.source)} · ${koPop ? "핀을 드래그해 원점 이동 가능" : "Drag pin to relocate origin"}</div>
        </div>
      `, { maxWidth: 300 });
      originMarker.on("popupopen", (ev) => {
        const root = ev.popup?.getElement?.();
        const btn = root?.querySelector?.("[data-popup-dossier]");
        if (btn) {
          btn.onclick = () => {
            originMarker.closePopup();
            openWeaponDossierModal(w.id);
          };
        }
      });
      originMarker.addTo(mapState.weaponRangeLayer);

      for (const hit of covered) {
        const key = hit.target.id;
        if (!highlightedTargets.has(key)) {
          highlightedTargets.set(key, { target: hit.target, entries: [] });
        }
        highlightedTargets.get(key).entries.push({
          weapon: w,
          nation,
          color,
          isDefense,
          distanceKm: hit.distanceKm,
          flightLabel: hit.flightLabel,
        });
      }
    }

    // Highlight strategic targets inside active rings
    for (const { target, entries } of highlightedTargets.values()) {
      const hasOffense = entries.some((e) => !e.isDefense);
      const dotColor = hasOffense ? "#ef4444" : "#0284c7";
      const marker = L.circleMarker([target.lat, target.lng], {
        radius: 5.5,
        color: "#ffffff",
        weight: 1.6,
        fillColor: dotColor,
        fillOpacity: 0.95,
      });
      const tipLines = entries
        .map((e) => `${e.nation.flag} ${escapeHtml(e.weapon.name.split("(")[0].trim())}: ${e.distanceKm.toLocaleString()}km (${e.flightLabel})`)
        .join("<br>");
      marker.bindTooltip(`<strong>${escapeHtml(target.name)}</strong><br>${tipLines}`, {
        direction: "top",
        offset: [0, -6],
      });
      marker.addTo(mapState.weaponRangeLayer);
    }
  }

  function syncWeaponLayerCheckbox(checked) {
    mapState.layersVisible.weaponRange = Boolean(checked);
    const chk = document.querySelector('[data-map-layer="weaponRange"]');
    if (chk) chk.checked = mapState.layersVisible.weaponRange;
    const panel = el("weapon-range-panel");
    if (panel) panel.classList.toggle("is-hidden", !mapState.layersVisible.weaponRange);
    if (mapState.leafletMap && mapState.weaponRangeLayer) {
      if (mapState.layersVisible.weaponRange && !mapState.leafletMap.hasLayer(mapState.weaponRangeLayer)) {
        mapState.weaponRangeLayer.addTo(mapState.leafletMap);
      } else if (!mapState.layersVisible.weaponRange && mapState.leafletMap.hasLayer(mapState.weaponRangeLayer)) {
        mapState.leafletMap.removeLayer(mapState.weaponRangeLayer);
      }
    }
    if (!checked && mapState.relocatingWeaponId) {
      setRelocateMode(null);
    }
  }

  function toggleWeaponSelection(weaponId) {
    if (!mapState.weaponsData) return;
    const idx = mapState.activeWeaponIds.indexOf(weaponId);
    mapState.activePresetId = null;
    if (idx >= 0) {
      mapState.activeWeaponIds.splice(idx, 1);
      if (mapState.relocatingWeaponId === weaponId) setRelocateMode(null);
    } else {
      if (mapState.activeWeaponIds.length >= MAX_ACTIVE_WEAPONS) {
        const dropped = mapState.activeWeaponIds.shift();
        if (mapState.relocatingWeaponId === dropped) setRelocateMode(null);
      }
      mapState.activeWeaponIds.push(weaponId);
      const w = (mapState.weaponsData.weapons || []).find((item) => item.id === weaponId);
      if (w?.origin && mapState.leafletMap) {
        const eff = getEffectiveOrigin(w);
        const zoom = w.range_km >= 4000 ? 3 : w.range_km >= 1200 ? 4 : 5;
        mapState.leafletMap.flyTo([eff.lat, eff.lng], zoom, { duration: 0.7 });
      }
    }
    renderWeaponRangeLayer();
    renderWeaponRangePanel();
  }

  function applyWeaponPreset(presetId) {
    const preset = (mapState.weaponsData?.presets || []).find((p) => p.id === presetId);
    if (!preset) return;
    mapState.activePresetId = preset.id;
    mapState.activeWeaponIds = (preset.weapon_ids || []).slice(0, MAX_ACTIVE_WEAPONS);
    if (mapState.relocatingWeaponId) setRelocateMode(null);
    if (!mapState.layersVisible.weaponRange) {
      syncWeaponLayerCheckbox(true);
    }
    if (preset.view && mapState.leafletMap) {
      mapState.leafletMap.flyTo([preset.view.lat, preset.view.lng], preset.view.zoom || 5, { duration: 0.75 });
    }
    renderWeaponRangeLayer();
    renderWeaponRangePanel();
  }

  function buildCostExchangeHtml(activeWeapons) {
    const offenses = activeWeapons.filter((w) => w.role !== "defense" && w.unit_cost_usd > 0);
    const defenses = activeWeapons.filter((w) => w.role === "defense" && w.unit_cost_usd > 0);
    if (!offenses.length || !defenses.length) return "";

    const salvo = mapState.salvoCount || 10;
    const interceptorsPerThreat = 2; // Standard Shoot-Look-Shoot / 2-per-target air-defense doctrine
    const pairs = [];
    for (const off of offenses) {
      for (const def of defenses) {
        if (pairs.length >= 4) break;
        const offTotal = off.unit_cost_usd * salvo;
        const defTotal = def.unit_cost_usd * salvo * interceptorsPerThreat;
        const ratio = defTotal / Math.max(1, offTotal);
        const offSharePct = Math.max(4, Math.min(96, Math.round((offTotal / (offTotal + defTotal)) * 100)));

        const koEcon = getLang() === "ko";
        let verdictLabel = koEcon ? "균형 교환비" : "Balanced Exchange";
        let verdictTone = "is-balanced";
        if (ratio >= 10) {
          verdictLabel = koEcon ? `방어 ${ratio.toFixed(1)}배 열세 · 고강도 비대칭` : `Defense ${ratio.toFixed(1)}× Costlier · Asymmetric`;
          verdictTone = "is-severe";
        } else if (ratio >= 2) {
          verdictLabel = koEcon ? `방어 ${ratio.toFixed(1)}배 부담` : `Defense ${ratio.toFixed(1)}× Burden`;
          verdictTone = "is-warn";
        } else if (ratio < 0.8) {
          verdictLabel = koEcon ? `방어 비용 우위 (${(1 / ratio).toFixed(1)}배)` : `Defense Cost Advantage (${(1 / ratio).toFixed(1)}×)`;
          verdictTone = "is-favorable";
        }

        const offMeta = getWeaponMeta(off);
        const defMeta = getWeaponMeta(def);
        pairs.push(`
          <div class="wr-econ-row">
            <div class="wr-econ-row-head">
              <span class="wr-econ-match">
                <strong>${offMeta.nation.flag} ${escapeHtml(off.name.split("(")[0].trim())}</strong>
                <em>(${formatUsdCompact(off.unit_cost_usd)})</em>
                <span class="wr-econ-vs">vs</span>
                <strong>${defMeta.nation.flag} ${escapeHtml(def.name.split("(")[0].trim())}</strong>
                <em>(${formatUsdCompact(def.unit_cost_usd)} ×2)</em>
              </span>
              <span class="wr-econ-badge ${verdictTone}">${verdictLabel}</span>
            </div>
            <div class="wr-econ-bar" aria-hidden="true">
              <span class="wr-econ-bar-off" style="width:${offSharePct}%"></span>
              <span class="wr-econ-bar-def" style="width:${100 - offSharePct}%"></span>
            </div>
            <div class="wr-econ-totals">
              <span>${koEcon ? `공격 ${salvo}발 추정` : `Offense (${salvo} salvo)`}: <strong>${formatUsdCompact(offTotal)}</strong></span>
              <span>${koEcon ? `요격 ${salvo * interceptorsPerThreat}발 추정` : `Intercept (${salvo * interceptorsPerThreat} shots)`}: <strong>${formatUsdCompact(defTotal)}</strong></span>
            </div>
          </div>
        `);
      }
    }

    const koEconHdr = getLang() === "ko";
    const salvoBtns = [10, 50, 100].map((cnt) => `
      <button type="button" class="wr-salvo-btn ${salvo === cnt ? "is-active" : ""}" data-wr-salvo="${cnt}">${koEconHdr ? `${cnt}발${cnt === 100 ? " 포화" : ""}` : `${cnt}${cnt === 100 ? " Saturation" : " Salvo"}`}</button>
    `).join("");

    return `
      <section class="wr-econ-panel" aria-label="${koEconHdr ? "비대칭 비용 교환비 시뮬레이션" : "Asymmetric Cost-Exchange Simulation"}">
        <div class="wr-econ-head">
          <div class="wr-econ-title">
            <strong>⚖️ ${koEconHdr ? "비대칭 비용 교환비 · 요격 경제성" : "Asymmetric Cost-Exchange · Intercept Economics"}</strong>
            <span class="wr-econ-sub">${koEconHdr ? "표준 2발 동시 요격 교리 기준 (공개 추정 단가)" : "Standard 2-interceptor doctrine (open-source unit estimates)"}</span>
          </div>
          <div class="wr-salvo-group" role="group" aria-label="${koEconHdr ? "동시 발사 수량" : "Salvo size"}">${salvoBtns}</div>
        </div>
        <div class="wr-econ-grid">${pairs.join("")}</div>
      </section>
    `;
  }

  const _weaponMatchCache = new Map();

  function matchWeaponsInText(text) {
    const weapons = mapState.weaponsData?.weapons || [];
    if (!weapons.length || !text) return [];
    const key = String(text).slice(0, 220);
    if (_weaponMatchCache.has(key)) return _weaponMatchCache.get(key);
    const hay = String(text).toLowerCase();
    const matched = [];
    const seen = new Set();

    for (const w of weapons) {
      if (seen.has(w.id)) continue;
      const kws = Array.isArray(w.match_keywords) ? w.match_keywords : [];
      for (const rawKw of kws) {
        const kw = String(rawKw || "").trim().toLowerCase();
        if (!kw) continue;
        let hit = false;
        if (/^[a-z0-9-]+$/.test(kw) && kw.length <= 6) {
          const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          hit = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(hay);
        } else {
          hit = hay.includes(kw);
        }
        if (hit) {
          seen.add(w.id);
          matched.push(w);
          break;
        }
      }
      if (matched.length >= 3) break;
    }
    if (_weaponMatchCache.size > 500) _weaponMatchCache.clear();
    _weaponMatchCache.set(key, matched);
    return matched;
  }

  function scanLiveOsintWeapons() {
    const signals = getAppData()?.signals || [];
    if (!signals.length || !mapState.weaponsData?.weapons?.length) return [];
    const byId = new Map();
    for (const sig of signals) {
      if (sig.channel === "CH-02") continue;
      const hits = matchWeaponsInText(`${sig.title || ""} ${sig.summary || ""}`);
      for (const w of hits) {
        if (!byId.has(w.id)) {
          byId.set(w.id, { weapon: w, count: 0, latestSignal: sig });
        }
        byId.get(w.id).count += 1;
      }
    }
    return Array.from(byId.values()).sort((a, b) => b.count - a.count);
  }

  function openWeaponFromIntel(weaponIds, meta = null) {
    const validIds = (Array.isArray(weaponIds) ? weaponIds : [weaponIds])
      .filter((id) => (mapState.weaponsData?.weapons || []).some((w) => w.id === id))
      .slice(0, MAX_ACTIVE_WEAPONS);
    if (!validIds.length) return;

    mapState.activePresetId = null;
    mapState.activeWeaponIds = validIds;
    mapState.osintContext = meta || null;
    if (mapState.relocatingWeaponId) setRelocateMode(null);
    setReturnContext({
      sourceTab: meta?.sourceTab || "signals",
      badgeEn: meta?.badgeEn || "OSINT SYNC",
      badgeKo: meta?.badgeKo || "OSINT 연동",
      labelEn: meta?.labelEn || "Return to Intel Feed",
      labelKo: meta?.labelKo || "첩보 피드로 복귀",
      detail: meta?.title || "",
    });

    if (window.WW3App?.switchTab) {
      window.WW3App.switchTab("map");
    }
    syncWeaponLayerCheckbox(true);

    const primary = (mapState.weaponsData?.weapons || []).find((w) => w.id === validIds[0]);
    const renderNow = () => {
      ensureLeafletMap();
      renderWeaponRangePanel();
      renderWeaponRangeLayer();
      if (primary && mapState.leafletMap) {
        const eff = getEffectiveOrigin(primary);
        const zoom = primary.range_km >= 4000 ? 3 : primary.range_km >= 1200 ? 4 : 5;
        mapState.leafletMap.flyTo([eff.lat, eff.lng], zoom, { duration: 0.75 });
      }
      el("weapon-range-panel")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    };
    window.setTimeout(renderNow, 90);
  }

  function syncWargameTurn(ctx) {
    if (!ctx) return;
    const weapons = mapState.weaponsData?.weapons || [];
    const validIds = (Array.isArray(ctx.weapons) ? ctx.weapons : [])
      .filter((id) => weapons.some((w) => w.id === id))
      .slice(0, MAX_ACTIVE_WEAPONS);

    mapState.activePresetId = null;
    mapState.osintContext = null;
    mapState.wargameContext = {
      scenarioId: ctx.scenarioId || "",
      scenarioCode: ctx.scenarioCode || "WG",
      scenarioTitle: ctx.scenarioTitle || "",
      turnCode: ctx.turnCode || "",
      turnPhase: ctx.turnPhase || "",
      mapFocus: ctx.mapFocus || "global",
      ww3Score: ctx.ww3Score,
      defcon: ctx.defcon,
      isAar: Boolean(ctx.isAar),
    };
    if (validIds.length) {
      mapState.activeWeaponIds = validIds;
    }
    if (mapState.relocatingWeaponId) setRelocateMode(null);
    setReturnContext({
      sourceTab: "simulator",
      badgeEn: "WARGAME SYNC",
      badgeKo: "워게임 연동",
      labelEn: "Return to Wargame",
      labelKo: "워게임으로 복귀",
      detail: `${ctx.scenarioCode || "WG"} · ${ctx.turnCode || "AAR"} ${ctx.scenarioTitle || ""}`.trim(),
    });

    if (window.WW3App?.switchTab) {
      window.WW3App.switchTab("map");
    }
    syncWeaponLayerCheckbox(true);

    const renderNow = () => {
      ensureLeafletMap();
      if (ctx.mapFocus) {
        zoomToRegion(ctx.mapFocus);
      }
      renderWeaponRangePanel();
      renderWeaponRangeLayer();
      el("weapon-range-panel")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    };
    window.setTimeout(renderNow, 95);
  }

  function clearWargameSync() {
    mapState.wargameContext = null;
    if (mapState.returnContext?.sourceTab === "simulator") {
      setReturnContext(null);
    }
    renderWeaponRangePanel();
  }

  function renderWeaponRangePanel() {
    const panel = el("weapon-range-panel");
    if (!panel) return;
    if (!mapState.layersVisible.weaponRange) {
      panel.classList.add("is-hidden");
      return;
    }
    panel.classList.remove("is-hidden");

    const isKo = getLang() === "ko";
    if (!mapState.weaponsData) {
      panel.innerHTML = `<div class="wr-loading">${isKo ? "무기 사정거리 데이터를 불러오는 중..." : "Loading weapon range catalog..."}</div>`;
      return;
    }

    const { nations = [], categories = {}, presets = [], weapons = [], meta = {} } = mapState.weaponsData;
    const activeSet = new Set(mapState.activeWeaponIds);
    const weaponsById = new Map(weapons.map((w) => [w.id, w]));
    const activeWeapons = mapState.activeWeaponIds.map((wid) => weaponsById.get(wid)).filter(Boolean);
    const customCount = Object.keys(mapState.customOrigins || {}).length;
    const relocatingWeapon = mapState.relocatingWeaponId ? weaponsById.get(mapState.relocatingWeaponId) : null;
    const liveDetected = scanLiveOsintWeapons();

    const searchQ = (mapState.weaponSearch || "").trim().toLowerCase();
    const filteredWeapons = weapons.filter((w) => {
      if (mapState.weaponCountryFilter !== "ALL" && w.country !== mapState.weaponCountryFilter) return false;
      if (mapState.weaponCategoryFilter !== "ALL" && w.category !== mapState.weaponCategoryFilter) return false;
      if (searchQ) {
        const { nation, cat } = getWeaponMeta(w);
        const hay = `${w.name} ${nation.name} ${cat.label} ${(w.match_keywords || []).join(" ")}`.toLowerCase();
        if (!hay.includes(searchQ)) return false;
      }
      return true;
    });

    const presetBtnsHtml = presets.map((p) => `
      <button type="button" class="wr-preset-btn ${mapState.activePresetId === p.id ? "is-active" : ""}" data-wr-preset="${escapeHtml(p.id)}" title="${escapeHtml(p.subtitle)}">
        <span>${escapeHtml(p.title)}</span>
      </button>
    `).join("");

    const nationPillsHtml = [
      `<button type="button" class="wr-filter-pill ${mapState.weaponCountryFilter === "ALL" ? "is-active" : ""}" data-wr-country="ALL">전체 ${nations.length}주체 (${weapons.length}종)</button>`,
      ...nations.map((n) => `
        <button type="button" class="wr-filter-pill ${mapState.weaponCountryFilter === n.code ? "is-active" : ""}" data-wr-country="${escapeHtml(n.code)}">${n.flag} ${escapeHtml(n.name)}</button>
      `),
    ].join("");

    const catPillsHtml = [
      `<button type="button" class="wr-cat-pill ${mapState.weaponCategoryFilter === "ALL" ? "is-active" : ""}" data-wr-cat="ALL">전체 유형</button>`,
      ...Object.entries(categories).map(([key, c]) => `
        <button type="button" class="wr-cat-pill ${mapState.weaponCategoryFilter === key ? "is-active" : ""}" data-wr-cat="${escapeHtml(key)}" style="--wr-cat-color:${c.color}">
          <i class="wr-cat-dot" style="background:${c.color}"></i>${escapeHtml(c.label)}
        </button>
      `),
    ].join("");

    const weaponChipsHtml = filteredWeapons.map((w) => {
      const { cat, nation } = getWeaponMeta(w);
      const isSelected = activeSet.has(w.id);
      return `
        <button type="button" class="wr-weapon-chip ${isSelected ? "is-selected" : ""} ${w.role === "defense" ? "is-defense" : "is-offense"}" data-wr-weapon="${escapeHtml(w.id)}" style="--wr-accent:${cat.color}">
          <span class="wr-chip-flag">${nation.flag}</span>
          <span class="wr-chip-body">
            <span class="wr-chip-name">${escapeHtml(w.name)}</span>
            <span class="wr-chip-meta">${escapeHtml(cat.short)} · <strong>${Number(w.range_km).toLocaleString()}km</strong> · ${formatSpeedShort(w.speed_mach)}</span>
          </span>
        </button>
      `;
    }).join("");

    const activeCardsHtml = activeWeapons.map((w) => {
      const { cat, nation } = getWeaponMeta(w);
      const effOrigin = getEffectiveOrigin(w);
      const isDefense = w.role === "defense";
      const isRelocating = mapState.relocatingWeaponId === w.id;
      const covered = findCoveredTargets(w);
      const targetBadges = covered.slice(0, 4).map((hit) => `
        <span class="wr-target-chip ${isDefense ? "is-protected" : "is-exposed"}">
          ${escapeHtml(hit.target.name)} <em>${hit.distanceKm.toLocaleString()}km · ${hit.flightLabel}</em>
        </span>
      `).join("");
      const moreCount = covered.length > 4 ? `<span class="wr-target-more">+${covered.length - 4} ${isKo ? "개 거점" : "more"}</span>` : "";

      return `
        <article class="wr-active-card ${isRelocating ? "is-relocating" : ""}" style="--wr-accent:${cat.color}">
          <div class="wr-active-top">
            <div class="wr-active-title-wrap">
              <span class="wr-active-badge" style="background:${cat.color}">${escapeHtml(cat.short)}</span>
              <strong class="wr-active-name">${nation.flag} ${escapeHtml(w.name)}</strong>
            </div>
            <div class="wr-card-tools">
              <button type="button" class="wr-mini-btn is-dossier" data-wr-dossier="${escapeHtml(w.id)}" title="${isKo ? "탄두·CEP·보유량·실전이력·천적 무기 보기" : "View warhead, CEP, stockpile & counters"}">📋 ${isKo ? "상세" : "Specs"}</button>
              <button type="button" class="wr-mini-btn ${isRelocating ? "is-active" : ""}" data-wr-relocate="${escapeHtml(w.id)}" title="${isKo ? "지도 클릭으로 발사·배치 원점 이동" : "Click map to relocate launch origin"}">📍 ${isKo ? "원점" : "Origin"}</button>
              ${effOrigin.isCustom ? `<button type="button" class="wr-mini-btn" data-wr-reset-origin="${escapeHtml(w.id)}" title="${isKo ? "기본 원점으로 복귀" : "Reset to default origin"}">↺</button>` : ""}
              <button type="button" class="wr-remove-btn" data-wr-remove="${escapeHtml(w.id)}" aria-label="${isKo ? "제거" : "Remove"}">✕</button>
            </div>
          </div>
          <div class="wr-active-specs">
            <span>${isKo ? "사거리" : "Range"} <strong>${Number(w.range_km).toLocaleString()} km</strong></span>
            <span>${isKo ? "속도" : "Speed"} <strong>${formatSpeedLabel(w.speed_mach)}</strong></span>
            ${w.unit_cost_usd ? `<span>${isKo ? "단가" : "Cost"} <strong>${formatUsdCompact(w.unit_cost_usd)}</strong></span>` : ""}
          </div>
          <div class="wr-active-origin ${effOrigin.isCustom ? "is-custom" : ""}">${isKo ? "원점" : "Origin"}: ${escapeHtml(effOrigin.name)}</div>
          ${w.secondary_ring ? `<div class="wr-dual-badge ${w.secondary_ring.type === "radar" ? "is-radar" : "is-heavy"}">${w.secondary_ring.type === "radar" ? "📡" : "💥"} ${escapeHtml(w.secondary_ring.label)}</div>` : ""}
          <div class="wr-active-targets">
            <span class="wr-targets-label">${isDefense ? (isKo ? "방공 커버 거점" : "Air-Defense Coverage") : (isKo ? "사정권 노출 거점" : "Exposed Hubs")} (${covered.length})</span>
            <div class="wr-targets-list">
              ${targetBadges || `<span class="wr-target-empty">${isKo ? "주요 등록 거점 외 구역" : "Outside indexed hubs"}</span>`}
              ${moreCount}
            </div>
          </div>
        </article>
      `;
    }).join("");

    const econHtml = buildCostExchangeHtml(activeWeapons);

    const relocateBannerHtml = relocatingWeapon ? `
      <div class="wr-relocate-banner" role="status">
        <span>📍 <strong>${escapeHtml(relocatingWeapon.name)}</strong> ${isKo ? "이동식 발사대(TEL) 원점 배치 모드 — 아래 지도의 원하는 지점을 클릭하거나 지도 위 핀을 직접 드래그하세요." : "TEL Origin Placement Mode — Click any point on the map below or drag the weapon pin directly."}</span>
        <button type="button" class="wr-mini-btn" data-wr-cancel-relocate>${isKo ? "취소" : "Cancel"}</button>
      </div>
    ` : "";
    const wgCtx = mapState.wargameContext;
    const wargameBannerHtml = wgCtx ? `
      <div class="wr-wargame-banner" role="status">
        <div class="wr-wg-body">
          <span class="wr-wg-tag">🎲 ${isKo ? "워게임 전선 동기화" : "WARGAME SYNC"}</span>
          <span class="wr-wg-code mono">${escapeHtml(wgCtx.scenarioCode)} · ${escapeHtml(wgCtx.turnCode || "AAR")}</span>
          <strong class="wr-wg-title">${escapeHtml(wgCtx.scenarioTitle)}</strong>
          ${wgCtx.turnPhase ? `<span class="wr-wg-phase">— ${escapeHtml(wgCtx.turnPhase)}</span>` : ""}
          ${Number.isFinite(Number(wgCtx.ww3Score)) ? `<span class="wr-wg-score mono">WW3 ${Number(wgCtx.ww3Score).toFixed(1)} · DEFCON ${escapeHtml(wgCtx.defcon ?? "-")}</span>` : ""}
        </div>
        <div class="wr-wg-actions">
          <button type="button" class="wr-mini-btn is-active" data-wr-return-wargame>← ${isKo ? "워게임으로 복귀" : "Return to Wargame"}</button>
          <button type="button" class="wr-mini-btn" data-wr-clear-wargame>${isKo ? "동기화 해제" : "Unsync"}</button>
        </div>
      </div>
    ` : "";

    const osintCtx = mapState.osintContext;
    const osintContextHtml = osintCtx?.title ? `
      <div class="wr-osint-context" role="status">
        <span class="wr-osint-ctx-body">
          <span class="wr-osint-tag">📡 ${isKo ? "라이브 OSINT 연동" : "LIVE OSINT SYNC"}</span>
          ${osintCtx.source ? `<strong class="wr-osint-src">${escapeHtml(osintCtx.source)}</strong>` : ""}
          ${osintCtx.url && /^https?:\/\//i.test(osintCtx.url)
            ? `<a href="${escapeHtml(osintCtx.url)}" target="_blank" rel="noopener noreferrer" class="wr-osint-link">${escapeHtml(osintCtx.title)} ↗</a>`
            : `<span>${escapeHtml(osintCtx.title)}</span>`}
        </span>
        <button type="button" class="wr-mini-btn" data-wr-clear-osint>${isKo ? "닫기" : "Close"}</button>
      </div>
    ` : "";

    const liveOsintStripHtml = liveDetected.length ? `
      <div class="wr-osint-strip">
        <span class="wr-osint-strip-lbl">📡 ${isKo ? "실시간 뉴스 포착 무기" : "Weapons Detected in Live Wire"}</span>
        <div class="wr-osint-chips">
          ${liveDetected.slice(0, 6).map((item) => {
            const { cat, nation } = getWeaponMeta(item.weapon);
            const isSel = activeSet.has(item.weapon.id);
            const sig = item.latestSignal || {};
            return `
              <button
                type="button"
                class="wr-osint-chip ${isSel ? "is-active" : ""}"
                style="--wr-accent:${cat.color}"
                data-wr-osint-weapon="${escapeHtml(item.weapon.id)}"
                data-wr-osint-title="${escapeHtml(sig.title || "")}"
                data-wr-osint-source="${escapeHtml(sig.source_name || "")}"
                data-wr-osint-url="${escapeHtml(sig.url || "")}"
                title="${escapeHtml(sig.title || "")}"
              >
                <i class="wr-cat-dot" style="background:${cat.color}"></i>
                <span>${nation.flag} ${escapeHtml(item.weapon.name.split("(")[0].trim())}</span>
                <em>${isKo ? `${item.count}건` : `${item.count}`}</em>
              </button>
            `;
          }).join("")}
        </div>
      </div>
    ` : "";

    panel.innerHTML = `
      <div class="wr-head">
        <div class="wr-head-title">
          <strong>🎯 ${isKo ? "무기 · 비대칭전력 사정거리 시뮬레이터" : "Weapon &amp; Asymmetric Range Simulator"}</strong>
          <span class="wr-count-pill">${mapState.activeWeaponIds.length} / ${MAX_ACTIVE_WEAPONS} ${isKo ? "오버레이" : "Overlays"}</span>
        </div>
        <div class="wr-head-actions">
          <div class="wr-presets">${presetBtnsHtml}</div>
          <button type="button" class="wr-ghost-btn wr-dual-toggle ${mapState.showDualRings ? "is-active" : ""}" data-wr-toggle-dual title="${isKo ? "방공망 레이더 탐지 외곽 링 및 탄도미사일 고중량 탄두 내측 링 표시" : "Toggle radar outer ring &amp; heavy-warhead inner ring"}">◎ ${isKo ? "이중 링" : "Dual Rings"} ${mapState.showDualRings ? "ON" : "OFF"}</button>
          ${customCount > 0 ? `<button type="button" class="wr-ghost-btn" data-wr-reset-all-origins>${isKo ? `원점 초기화 (${customCount})` : `Reset Origins (${customCount})`}</button>` : ""}
          <button type="button" class="wr-ghost-btn" data-wr-clear ${mapState.activeWeaponIds.length === 0 ? "disabled" : ""}>${isKo ? "초기화" : "Clear"}</button>
          <button type="button" class="wr-ghost-btn" data-wr-close>${isKo ? "닫기" : "Close"}</button>
        </div>
      </div>

      ${wargameBannerHtml}
      ${osintContextHtml}
      ${relocateBannerHtml}
      ${liveOsintStripHtml}

      <div class="wr-filters">
        <div class="wr-filter-row" role="group" aria-label="${isKo ? "국가 필터" : "Country filter"}">${nationPillsHtml}</div>
        <div class="wr-filter-row wr-cat-search-row" role="group" aria-label="${isKo ? "무기 유형 필터" : "Weapon category filter"}">
          ${catPillsHtml}
          <input
            type="search"
            id="wr-search-input"
            class="wr-search-input"
            value="${escapeHtml(mapState.weaponSearch || "")}"
            placeholder="${isKo ? "무기명·국가 검색 (예: 스톰 섀도, 후티, 아이언 빔)..." : "Search weapons or nations (e.g. Storm Shadow, Iron Beam)..."}"
            aria-label="${isKo ? "무기 검색" : "Search weapons"}"
          />
        </div>
      </div>

      <div id="wr-chips-grid" class="wr-chips-grid">${weaponChipsHtml || `<div class="wr-empty-msg">${isKo ? "선택한 필터에 해당하는 무기가 없습니다." : "No weapons match the selected filter."}</div>`}</div>

      ${activeCardsHtml ? `<div class="wr-active-grid">${activeCardsHtml}</div>` : `
        <div class="wr-hint-bar">${isKo ? `상단 전선 프리셋을 누르거나 무기를 최대 ${MAX_ACTIVE_WEAPONS}개까지 선택하면 지도 위에 대권(Geodesic) 사정거리와 거점별 예상 비행시간이 표시됩니다.` : `Pick a theater preset above or select up to ${MAX_ACTIVE_WEAPONS} weapons to plot geodesic range rings and estimated flight times.`}</div>
      `}

      ${econHtml}

      <div class="wr-foot-note">${escapeHtml(meta.disclaimer || "")} · ${isKo ? "지도 위 무기 핀(✥)을 직접 드래그해 이동식 발사대·함정·포대 재배치를 시뮬레이션할 수 있습니다." : "Drag weapon pins (✥) directly on the map to simulate TEL, naval, or battery relocation."}</div>
    `;

    panel.querySelectorAll("[data-wr-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mapState.osintContext = null;
        mapState.wargameContext = null;
        applyWeaponPreset(btn.dataset.wrPreset);
      });
    });
    panel.querySelector("[data-wr-return-wargame]")?.addEventListener("click", () => {
      window.WW3App?.switchTab?.("simulator");
    });
    panel.querySelector("[data-wr-clear-wargame]")?.addEventListener("click", () => {
      clearWargameSync();
    });
    panel.querySelectorAll("[data-wr-osint-weapon]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const wid = btn.dataset.wrOsintWeapon;
        if (!wid) return;
        mapState.osintContext = {
          title: btn.dataset.wrOsintTitle || "",
          source: btn.dataset.wrOsintSource || "",
          url: btn.dataset.wrOsintUrl || "",
        };
        if (!mapState.activeWeaponIds.includes(wid)) {
          toggleWeaponSelection(wid);
        } else {
          const w = weaponsById.get(wid);
          if (w && mapState.leafletMap) {
            const eff = getEffectiveOrigin(w);
            const zoom = w.range_km >= 4000 ? 3 : w.range_km >= 1200 ? 4 : 5;
            mapState.leafletMap.flyTo([eff.lat, eff.lng], zoom, { duration: 0.7 });
          }
          renderWeaponRangePanel();
        }
      });
    });
    panel.querySelector("[data-wr-clear-osint]")?.addEventListener("click", () => {
      mapState.osintContext = null;
      renderWeaponRangePanel();
    });
    panel.querySelectorAll("[data-wr-country]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mapState.weaponCountryFilter = btn.dataset.wrCountry || "ALL";
        renderWeaponRangePanel();
      });
    });
    panel.querySelectorAll("[data-wr-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mapState.weaponCategoryFilter = btn.dataset.wrCat || "ALL";
        renderWeaponRangePanel();
      });
    });
    const bindWeaponChipClicks = (rootEl) => {
      rootEl?.querySelectorAll("[data-wr-weapon]").forEach((btn) => {
        btn.addEventListener("click", () => toggleWeaponSelection(btn.dataset.wrWeapon));
      });
    };
    const searchInput = panel.querySelector("#wr-search-input");
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        mapState.weaponSearch = searchInput.value;
        window.clearTimeout(searchTimers.weapon);
        searchTimers.weapon = window.setTimeout(() => {
          const grid = el("wr-chips-grid");
          if (!grid) return;
          const q = (mapState.weaponSearch || "").trim().toLowerCase();
          const curActiveSet = new Set(mapState.activeWeaponIds);
          const nextFiltered = weapons.filter((w) => {
            if (mapState.weaponCountryFilter !== "ALL" && w.country !== mapState.weaponCountryFilter) return false;
            if (mapState.weaponCategoryFilter !== "ALL" && w.category !== mapState.weaponCategoryFilter) return false;
            if (q) {
              const { nation, cat } = getWeaponMeta(w);
              const hay = `${w.name} ${nation.name} ${cat.label} ${(w.match_keywords || []).join(" ")}`.toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          });
          const nextHtml = nextFiltered.map((w) => {
            const { cat, nation } = getWeaponMeta(w);
            const isSelected = curActiveSet.has(w.id);
            return `
              <button type="button" class="wr-weapon-chip ${isSelected ? "is-selected" : ""} ${w.role === "defense" ? "is-defense" : "is-offense"}" data-wr-weapon="${escapeHtml(w.id)}" style="--wr-accent:${cat.color}">
                <span class="wr-chip-flag">${nation.flag}</span>
                <span class="wr-chip-body">
                  <span class="wr-chip-name">${escapeHtml(w.name)}</span>
                  <span class="wr-chip-meta">${escapeHtml(cat.short)} · <strong>${Number(w.range_km).toLocaleString()}km</strong> · ${formatSpeedShort(w.speed_mach)}</span>
                </span>
              </button>
            `;
          }).join("");
          grid.innerHTML = nextHtml || `<div class="wr-empty-msg">${isKo ? "선택한 필터에 해당하는 무기가 없습니다." : "No weapons match the selected filter."}</div>`;
          bindWeaponChipClicks(grid);
        }, 120);
      });
    }
    bindWeaponChipClicks(el("wr-chips-grid"));
    panel.querySelectorAll("[data-wr-remove]").forEach((btn) => {
      btn.addEventListener("click", () => toggleWeaponSelection(btn.dataset.wrRemove));
    });
    panel.querySelector("[data-wr-toggle-dual]")?.addEventListener("click", () => {
      mapState.showDualRings = !mapState.showDualRings;
      renderWeaponRangeLayer();
      renderWeaponRangePanel();
    });
    panel.querySelectorAll("[data-wr-dossier]").forEach((btn) => {
      btn.addEventListener("click", () => openWeaponDossierModal(btn.dataset.wrDossier));
    });
    panel.querySelectorAll("[data-wr-relocate]").forEach((btn) => {
      btn.addEventListener("click", () => setRelocateMode(btn.dataset.wrRelocate));
    });
    panel.querySelectorAll("[data-wr-reset-origin]").forEach((btn) => {
      btn.addEventListener("click", () => {
        delete mapState.customOrigins[btn.dataset.wrResetOrigin];
        renderWeaponRangeLayer();
        renderWeaponRangePanel();
      });
    });
    panel.querySelector("[data-wr-cancel-relocate]")?.addEventListener("click", () => {
      setRelocateMode(null);
    });
    panel.querySelector("[data-wr-reset-all-origins]")?.addEventListener("click", () => {
      mapState.customOrigins = {};
      if (mapState.relocatingWeaponId) setRelocateMode(null);
      renderWeaponRangeLayer();
      renderWeaponRangePanel();
    });
    panel.querySelectorAll("[data-wr-salvo]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mapState.salvoCount = Number(btn.dataset.wrSalvo) || 10;
        renderWeaponRangePanel();
      });
    });
    panel.querySelector("[data-wr-clear]")?.addEventListener("click", () => {
      mapState.activeWeaponIds = [];
      mapState.activePresetId = null;
      mapState.customOrigins = {};
      mapState.osintContext = null;
      mapState.wargameContext = null;
      if (mapState.relocatingWeaponId) setRelocateMode(null);
      renderWeaponRangeLayer();
      renderWeaponRangePanel();
    });
    panel.querySelector("[data-wr-close]")?.addEventListener("click", () => {
      syncWeaponLayerCheckbox(false);
      document.querySelector('[data-map-preset="weapons"]')?.classList.remove("is-active");
      syncSingleLayer("weaponRange");
    });
  }

  function openWeaponDossierModal(weaponId) {
    const dlg = el("weapon-dossier-dialog");
    const weapons = mapState.weaponsData?.weapons || [];
    const w = weapons.find((item) => item.id === weaponId);
    if (!dlg || !w) return;

    const { cat, nation } = getWeaponMeta(w);
    const effOrigin = getEffectiveOrigin(w);
    const isDefense = w.role === "defense";
    const ds = w.dossier || {};
    const weaponsById = new Map(weapons.map((item) => [item.id, item]));
    const activeSet = new Set(mapState.activeWeaponIds);

    const counters = (ds.counter_ids || []).map((cid) => weaponsById.get(cid)).filter(Boolean);
    const counterCardsHtml = counters.map((cw) => {
      const cMeta = getWeaponMeta(cw);
      const alreadyOnMap = activeSet.has(cw.id);
      return `
        <div class="wdos-counter-card" style="--wr-accent:${cMeta.cat.color}">
          <div class="wdos-counter-info">
            <div class="wdos-counter-name">
              <span>${cMeta.nation.flag}</span>
              <strong>${escapeHtml(cw.name)}</strong>
              <span class="wr-active-badge" style="background:${cMeta.cat.color}">${escapeHtml(cMeta.cat.short)}</span>
            </div>
            <div class="wdos-counter-meta">
              <span>${getLang() === "ko" ? "사거리" : "Range"} ${Number(cw.range_km).toLocaleString()}km</span>
              <span>·</span>
              <span>${formatSpeedLabel(cw.speed_mach)}</span>
              ${cw.unit_cost_usd ? `<span>·</span><span>${getLang() === "ko" ? "단가" : "Cost"} ${formatUsdCompact(cw.unit_cost_usd)}</span>` : ""}
            </div>
          </div>
          <button
            type="button"
            class="wdos-compare-btn ${alreadyOnMap ? "is-added" : ""}"
            data-wdos-compare="${escapeHtml(cw.id)}"
          >${alreadyOnMap ? (getLang() === "ko" ? "✓ 지도에 표시 중" : "✓ On Map") : (getLang() === "ko" ? "+ 지도에 겹쳐 비교" : "+ Overlay on Map")}</button>
        </div>
      `;
    }).join("");

    const koDos = getLang() === "ko";
    dlg.innerHTML = `
      <div class="tpeek-shell wdos-shell">
        <div class="tpeek-head">
          <div>
            <div class="wdos-kicker-row">
              <span class="wdos-nation">${nation.flag} ${escapeHtml(nation.name)}</span>
              <span class="wr-active-badge" style="background:${cat.color}">${escapeHtml(cat.label)}</span>
              ${ds.status ? `<span class="wdos-status-pill">${escapeHtml(ds.status)}</span>` : ""}
              ${ds.dual_capable ? `<span class="wdos-nuke-pill">☢️ ${koDos ? "핵·재래식 겸용 / 전략핵" : "Dual-Capable / Strategic Nuclear"}</span>` : ""}
            </div>
            <h2 class="tpeek-title">${escapeHtml(w.name)}</h2>
          </div>
          <button type="button" id="btn-close-wdos" class="tpeek-close" aria-label="${koDos ? "닫기" : "Close"}">✕</button>
        </div>

        <div class="wdos-metrics">
          <div class="wdos-metric">
            <span class="wdos-metric-lbl">${koDos ? "추정 사거리" : "Est. Range"}</span>
            <strong>${Number(w.range_km).toLocaleString()} km</strong>
          </div>
          <div class="wdos-metric">
            <span class="wdos-metric-lbl">${koDos ? "비행 속도" : "Flight Speed"}</span>
            <strong>${formatSpeedLabel(w.speed_mach)}</strong>
          </div>
          <div class="wdos-metric">
            <span class="wdos-metric-lbl">${koDos ? "추정 단가" : "Est. Unit Cost"}</span>
            <strong>${w.unit_cost_usd ? formatUsdCompact(w.unit_cost_usd) : escapeHtml(w.cost_est || "-")}</strong>
          </div>
          <div class="wdos-metric">
            <span class="wdos-metric-lbl">${koDos ? "정밀도 / 요격 특성" : "CEP / Intercept Profile"}</span>
            <strong>${escapeHtml(ds.cep_m || "-")}</strong>
          </div>
        </div>

        <div class="wdos-grid">
          <div class="wdos-spec-box">
            <span class="wdos-spec-lbl">${koDos ? "발사 플랫폼" : "Launch Platform"}</span>
            <p>${escapeHtml(ds.platform || "-")}</p>
          </div>
          <div class="wdos-spec-box">
            <span class="wdos-spec-lbl">${koDos ? "탄두 · 요격체" : "Warhead / Interceptor"}</span>
            <p>${escapeHtml(ds.warhead || "-")}</p>
          </div>
          <div class="wdos-spec-box">
            <span class="wdos-spec-lbl">${koDos ? "추정 보유량 · 생산력" : "Est. Stockpile &amp; Output"}</span>
            <p>${escapeHtml(ds.stockpile_est || "-")}</p>
          </div>
          <div class="wdos-spec-box">
            <span class="wdos-spec-lbl">${koDos ? "기준 발사·배치 원점" : "Reference Origin"}</span>
            <p>${escapeHtml(effOrigin.name)}${effOrigin.isCustom ? (koDos ? " (사용자 이동됨)" : " (Custom)") : ""}</p>
          </div>
        </div>

        <div class="wdos-combat">
          <div class="wdos-combat-lbl">⚔️ ${koDos ? "실전 투입 · 검증 이력" : "Combat Record &amp; Verification"}</div>
          <p class="wdos-combat-text">${escapeHtml(ds.combat_record || "-")}</p>
          <p class="wdos-summary">${escapeHtml(w.summary || "")}</p>
        </div>

        ${counters.length ? `
          <div class="wdos-counter-section">
            <div class="wdos-counter-head">
              <strong>${isDefense ? (koDos ? "🎯 주 요격 대상 위협 · 원클릭 비교" : "🎯 Primary Intercept Targets · 1-Click Overlay") : (koDos ? "🛡️ 천적 · 대응 방공체계 · 원클릭 비교" : "🛡️ Counter-Systems &amp; Air Defense · 1-Click Overlay")}</strong>
              ${ds.counter_note ? `<p class="wdos-counter-note">${escapeHtml(ds.counter_note)}</p>` : ""}
            </div>
            <div class="wdos-counter-list">${counterCardsHtml}</div>
          </div>
        ` : ""}

        <div class="tpeek-foot wdos-foot">
          <span class="wdos-src">${koDos ? "출처" : "Source"}: ${escapeHtml(w.source || (koDos ? "공개 출처 추정" : "Open-source estimate"))}</span>
          <button type="button" class="wr-preset-btn is-active" id="btn-wdos-close-foot">${koDos ? "확인" : "Done"}</button>
        </div>
      </div>
    `;

    const closeModal = () => {
      if (dlg.open) dlg.close();
    };
    dlg.querySelector("#btn-close-wdos")?.addEventListener("click", closeModal);
    dlg.querySelector("#btn-wdos-close-foot")?.addEventListener("click", closeModal);
    dlg.onclick = (e) => {
      if (e.target === dlg) closeModal();
    };

    dlg.querySelectorAll("[data-wdos-compare]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cid = btn.dataset.wdosCompare;
        if (!cid) return;
        mapState.activePresetId = null;
        if (!mapState.activeWeaponIds.includes(w.id)) {
          if (mapState.activeWeaponIds.length >= MAX_ACTIVE_WEAPONS) mapState.activeWeaponIds.shift();
          mapState.activeWeaponIds.push(w.id);
        }
        if (!mapState.activeWeaponIds.includes(cid)) {
          if (mapState.activeWeaponIds.length >= MAX_ACTIVE_WEAPONS) {
            const dropIdx = mapState.activeWeaponIds.findIndex((id) => id !== w.id);
            mapState.activeWeaponIds.splice(dropIdx >= 0 ? dropIdx : 0, 1);
          }
          mapState.activeWeaponIds.push(cid);
        }
        syncWeaponLayerCheckbox(true);
        closeModal();
        renderWeaponRangeLayer();
        renderWeaponRangePanel();
      });
    });

    if (!dlg.open) dlg.showModal();
  }

  function syncExpandBtnLabel() {
    const btn = el("btn-map-expand");
    const ico = el("map-expand-ico");
    const lbl = el("map-expand-label");
    if (!btn) return;
    const isKo = getLang() === "ko";
    const expanded = Boolean(mapState.isMapExpanded);
    btn.setAttribute("aria-pressed", String(expanded));
    const text = expanded ? (isKo ? "축소" : "Collapse") : (isKo ? "지도 확대" : "Expand");
    if (lbl) lbl.textContent = text;
    if (ico) ico.textContent = expanded ? "✕" : "⛶";
    btn.setAttribute("aria-label", text);
    btn.title = text;
  }

  function setMapExpanded(expanded) {
    mapState.isMapExpanded = Boolean(expanded);
    const ws = document.querySelector("#tab-map .map-workspace");
    if (ws) ws.classList.toggle("is-map-expanded", mapState.isMapExpanded);
    syncExpandBtnLabel();
    const invalidate = () => {
      if (mapState.leafletMap) mapState.leafletMap.invalidateSize({ animate: false });
    };
    window.requestAnimationFrame(invalidate);
    window.setTimeout(invalidate, 180);
  }

  function renderRelocateHud() {
    const hud = el("map-relocate-hud");
    const txt = el("map-relocate-hud-text");
    const cancelBtn = el("btn-map-relocate-cancel");
    if (!hud) return;
    const wid = mapState.relocatingWeaponId;
    if (!wid) {
      hud.classList.add("is-hidden");
      return;
    }
    const isKo = getLang() === "ko";
    const w = (mapState.weaponsData?.weapons || []).find((item) => item.id === wid);
    const wName = w ? w.name.split("(")[0].trim() : wid;
    if (txt) {
      txt.textContent = isKo
        ? `📍 ${wName} 원점 재배치 — 지도 위 원하는 지점을 클릭하세요`
        : `📍 Relocating ${wName} — Click any point on the map`;
    }
    if (cancelBtn) {
      cancelBtn.textContent = isKo ? "ESC · 취소" : "ESC · Cancel";
    }
    hud.classList.remove("is-hidden");
  }

  function setReturnContext(ctx) {
    mapState.returnContext = ctx || null;
    renderReturnBar();
  }

  function renderReturnBar() {
    const bar = el("map-return-bar");
    if (!bar) return;
    const ctx = mapState.returnContext;
    if (!ctx || !ctx.sourceTab) {
      bar.classList.add("is-hidden");
      bar.innerHTML = "";
      return;
    }
    const isKo = getLang() === "ko";
    const btnLabel = isKo ? (ctx.labelKo || "이전 화면으로 복귀") : (ctx.labelEn || "Return");
    const badge = isKo ? (ctx.badgeKo || "") : (ctx.badgeEn || "");
    const detail = ctx.detail || "";
    bar.classList.remove("is-hidden");
    bar.innerHTML = `
      <div class="map-return-left">
        <button type="button" class="map-return-btn" data-map-return-go>← ${escapeHtml(btnLabel)}</button>
        ${badge ? `<span class="map-return-badge">${escapeHtml(badge)}</span>` : ""}
        ${detail ? `<span class="map-return-detail" title="${escapeHtml(detail)}">${escapeHtml(detail)}</span>` : ""}
      </div>
      <button type="button" class="map-return-dismiss" data-map-return-dismiss aria-label="${isKo ? "닫기" : "Dismiss"}">✕</button>
    `;
    bar.querySelector("[data-map-return-go]")?.addEventListener("click", () => {
      const targetTab = ctx.sourceTab;
      if (targetTab) window.WW3App?.switchTab?.(targetTab);
    });
    bar.querySelector("[data-map-return-dismiss]")?.addEventListener("click", () => {
      setReturnContext(null);
    });
  }

  function bindMapControls() {
    const layerDetails = document.getElementById("map-layer-details");
    if (layerDetails && window.matchMedia && window.matchMedia("(max-width: 768px)").matches) {
      layerDetails.open = false;
    }
    el("btn-map-expand")?.addEventListener("click", () => {
      setMapExpanded(!mapState.isMapExpanded);
    });
    el("btn-map-relocate-cancel")?.addEventListener("click", () => {
      setRelocateMode(null);
    });
    if (!mapState.escapeBound) {
      mapState.escapeBound = true;
      document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape") return;
        if (document.querySelector("dialog[open]")) return;
        if (mapState.relocatingWeaponId) {
          setRelocateMode(null);
          return;
        }
        if (mapState.isMapExpanded && !el("tab-map")?.classList.contains("is-hidden")) {
          setMapExpanded(false);
        }
      });
    }
    syncExpandBtnLabel();
    document.querySelectorAll("[data-dossier-mode]").forEach((btn) => {
      btn.addEventListener("click", () => setDossierMode(btn.dataset.dossierMode));
    });
    document.querySelectorAll("[data-map-focus]").forEach((btn) => {
      btn.addEventListener("click", () => zoomToRegion(btn.dataset.mapFocus || "global"));
    });
    const MAP_PRESETS = {
      situation: { liveRadar: true, zones: true, intel: true, seismic: false, military: false, orbat: false, maritime: true, alliances: false, naval: false, weaponRange: false },
      military: { liveRadar: false, zones: true, intel: false, seismic: false, military: true, orbat: true, maritime: false, alliances: true, naval: true, weaponRange: false },
      maritime: { liveRadar: false, zones: true, intel: false, seismic: true, military: false, orbat: false, maritime: true, alliances: false, naval: true, weaponRange: false },
      weapons: { liveRadar: false, zones: true, intel: false, seismic: false, military: false, orbat: false, maritime: false, alliances: false, naval: false, weaponRange: true },
    };
    document.querySelectorAll("[data-map-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.mapPreset;
        const preset = MAP_PRESETS[key];
        if (!preset) return;
        const prevVis = { ...mapState.layersVisible };
        Object.assign(mapState.layersVisible, preset);
        document.querySelectorAll("[data-map-layer]").forEach((chk) => {
          chk.checked = Boolean(mapState.layersVisible[chk.dataset.mapLayer]);
        });
        document.querySelectorAll("[data-map-preset]").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.mapPreset === key);
        });
        for (const layerKey of Object.keys(preset)) {
          if (prevVis[layerKey] !== mapState.layersVisible[layerKey]) {
            syncSingleLayer(layerKey);
          }
        }
        if (key === "weapons") {
          ensureWeaponsDataLoaded().then(() => {
            if (mapState.activeWeaponIds.length === 0 && mapState.weaponsData?.presets?.length) {
              applyWeaponPreset(mapState.weaponsData.presets[0].id);
              return;
            }
            renderWeaponRangePanel();
            syncSingleLayer("weaponRange", { force: true });
          });
          return;
        }
        renderWeaponRangePanel();
      });
    });
    document.querySelectorAll("[data-map-layer]").forEach((chk) => {
      chk.addEventListener("change", () => {
        document.querySelectorAll("[data-map-preset]").forEach((b) => b.classList.remove("is-active"));
        const layerKey = chk.dataset.mapLayer;
        mapState.layersVisible[layerKey] = chk.checked;
        if (layerKey === "weaponRange") {
          if (chk.checked) {
            ensureWeaponsDataLoaded().then(() => {
              if (mapState.activeWeaponIds.length === 0 && mapState.weaponsData?.presets?.length) {
                applyWeaponPreset(mapState.weaponsData.presets[0].id);
                return;
              }
              renderWeaponRangePanel();
              syncSingleLayer("weaponRange", { force: true });
            });
            return;
          }
          renderWeaponRangePanel();
          syncSingleLayer("weaponRange");
          return;
        }
        syncSingleLayer(layerKey);
      });
    });
  }

  let _milDataPromise = null;
  let _weaponsDataPromise = null;

  function ensureMilDataLoaded() {
    if (mapState.milData) return Promise.resolve(mapState.milData);
    if (_milDataPromise) return _milDataPromise;
    _milDataPromise = fetch(MAP_DATA_URL, { cache: "no-cache" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json) mapState.milData = json;
        return mapState.milData;
      })
      .catch(() => null);
    return _milDataPromise;
  }

  function ensureWeaponsDataLoaded() {
    if (mapState.weaponsData) return Promise.resolve(mapState.weaponsData);
    if (_weaponsDataPromise) return _weaponsDataPromise;
    _weaponsDataPromise = fetch(WEAPONS_DATA_URL, { cache: "no-cache" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json) {
          mapState.weaponsData = json;
          _weaponMatchCache.clear();
          window.dispatchEvent(new CustomEvent("ww3:weaponsready"));
        }
        return mapState.weaponsData;
      })
      .catch(() => null);
    return _weaponsDataPromise;
  }

  async function initMapModule() {
    bindMapControls();
    mapState.initialized = true;

    let lastMapStateSig = "";
    const computeMapStateSig = () => {
      const ad = getAppData();
      return [
        ad?.updated_at || "",
        ad?.signals?.length || 0,
        ad?.overall?.score ?? "",
        ad?.seismic_events?.length || 0,
        getLang(),
      ].join("|");
    };

    const loadMapTabAssets = async () => {
      await Promise.all([ensureMilDataLoaded(), ensureWeaponsDataLoaded()]);
      mapState.dirty = false;
      lastMapStateSig = computeMapStateSig();
      ensureLeafletMap();
      renderMapMarkers();
      renderIntelDossier();
      renderMilitaryDossier();
      renderRankingTable();
      renderWeaponRangePanel();
    };
    loadMapTabAssetsFn = loadMapTabAssets;

    window.addEventListener("ww3:tabchange", (e) => {
      const tab = e.detail?.tab;
      if (tab === "map") {
        if (!mapState.leafletMap || !mapState.milData || mapState.dirty) {
          window.requestAnimationFrame(() => {
            loadMapTabAssets();
          });
        } else {
          window.requestAnimationFrame(() => {
            mapState.leafletMap?.invalidateSize({ animate: false });
          });
        }
      } else if (tab === "signals") {
        ensureWeaponsDataLoaded();
      }
    });

    window.addEventListener("ww3:statechange", () => {
      const mapHidden = el("tab-map")?.classList.contains("is-hidden");
      if (mapHidden || !mapState.milData) {
        mapState.dirty = true;
        return;
      }
      const nextSig = computeMapStateSig();
      if (nextSig === lastMapStateSig && mapState.leafletMap) {
        return;
      }
      lastMapStateSig = nextSig;
      renderIntelDossier();
      renderMilitaryDossier();
      renderRankingTable();
      renderReturnBar();
      renderRelocateHud();
      syncExpandBtnLabel();
      if (mapState.layersVisible.weaponRange) renderWeaponRangePanel();
      if (mapState.leafletMap) {
        renderMapMarkers();
      } else {
        const ad = getAppData();
        renderMaritimeGrayZoneLayer(ad, new Map((ad?.theaters || []).map((t) => [t.id, t])), getLang() === "ko");
      }
    });

    window.addEventListener("ww3:telemetry", () => {
      if (el("tab-map")?.classList.contains("is-hidden") || !mapState.milData) {
        mapState.dirty = true;
        return;
      }
      if (mapState.leafletMap) renderLiveRadarLayer();
      renderIntelDossier();
    });

    window.addEventListener("ww3:themechange", () => {
      updateTileTheme();
    });

    const initialTab = new URLSearchParams(window.location.search).get("tab");
    if (initialTab === "map" || !el("tab-map")?.classList.contains("is-hidden")) {
      await loadMapTabAssets();
    } else {
      // Prefetch heavy map/weapon JSON gently during browser idle time without blocking first paint
      const prefetch = () => {
        ensureWeaponsDataLoaded();
        ensureMilDataLoaded();
      };
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(prefetch, { timeout: 2500 });
      } else {
        window.setTimeout(prefetch, 1800);
      }
    }

    window.WW3Map = {
      focusZone: (zoneId) => ensureMilDataLoaded().then(() => focusZone(zoneId)),
      zoomToRegion: (regionId) => ensureMilDataLoaded().then(() => zoomToRegion(regionId)),
      applyWeaponPreset: (presetId) => ensureWeaponsDataLoaded().then(() => applyWeaponPreset(presetId)),
      matchWeaponsInText,
      openWeaponFromIntel: (ids, meta) => Promise.all([ensureMilDataLoaded(), ensureWeaponsDataLoaded()]).then(() => openWeaponFromIntel(ids, meta)),
      focusWeaponRange: (wid, title = "") => Promise.all([ensureMilDataLoaded(), ensureWeaponsDataLoaded()]).then(() => openWeaponFromIntel([wid], { sourceTab: "arsenal", badgeEn: "ARSENAL SYNC", badgeKo: "무기 도감 연동", labelEn: "Return to Arsenal", labelKo: "무기 · 현대전으로 복귀", title })),
      openWeaponDossierModal: (wid) => ensureWeaponsDataLoaded().then(() => openWeaponDossierModal(wid)),
      syncWargameTurn: (ctx) => Promise.all([ensureMilDataLoaded(), ensureWeaponsDataLoaded()]).then(() => syncWargameTurn(ctx)),
      clearWargameSync,
    };
  }

  initMapModule();
})();
