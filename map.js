(() => {
  const MAP_DATA_URL = "./data/military_power.json";

  const mapState = {
    milData: null,
    leafletMap: null,
    tileLayer: null,
    refTileLayer: null,
    zonesLayer: null,
    intelLayer: null,
    militaryLayer: null,
    navalLayer: null,
    seismicLayer: null,
    layersVisible: { zones: true, intel: true, military: true, naval: true, seismic: true },
    focusRegion: "global",
    dossierMode: "intel",
    selectedZoneId: "middle_east",
    selectedHotspot: null,
    selectedAsset: null,
    selectedSeismic: null,
    selectedCountryId: "KOR",
    compareCountryId: "PRK",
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

      mapState.zonesLayer = L.layerGroup().addTo(map);
      mapState.intelLayer = L.layerGroup().addTo(map);
      mapState.militaryLayer = L.layerGroup().addTo(map);
      mapState.navalLayer = L.layerGroup().addTo(map);
      mapState.seismicLayer = L.layerGroup().addTo(map);
      mapState.leafletMap = map;
    } else {
      mapState.leafletMap.invalidateSize();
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

  function focusZone(regionId) {
    window.WW3App?.switchTab?.("map");
    window.setTimeout(() => {
      ensureLeafletMap();
      zoomToRegion(regionId || "global");
    }, 65);
  }

  function renderMapMarkers() {
    if (!mapState.milData) return;
    const appData = getAppData();
    if (!mapState.leafletMap) {
      if (typeof window.L === "undefined") renderSvgFallbackMap();
      return;
    }

    const L = window.L;
    const isKo = getLang() === "ko";
    const theaterById = new Map((appData?.theaters || []).map((t) => [t.id, t]));

    mapState.zonesLayer.clearLayers();
    mapState.intelLayer.clearLayers();
    mapState.militaryLayer.clearLayers();
    mapState.navalLayer?.clearLayers();
    mapState.seismicLayer?.clearLayers();

    if (mapState.layersVisible.zones) {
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

    if (mapState.layersVisible.intel) {
      const clusters = geotagSignals(appData, mapState.milData);
      for (const cl of clusters) {
        const count = cl.signals.length;
        const marker = L.marker([cl.lat, cl.lng], {
          icon: L.divIcon({
            className: "map-intel-icon",
            html: `<button type="button" class="map-intel-pin ${cl.hasHigh ? "is-high" : ""}" title="${escapeHtml(isKo ? cl.place_ko : cl.place)}">📡 ${count}</button>`,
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
          const note = el("map-status-note");
          if (note) note.textContent = `${isKo ? cl.place_ko : cl.place} (${count})`;
        });
        marker.addTo(mapState.intelLayer);
      }
    }

    if (mapState.layersVisible.naval && mapState.navalLayer) {
      for (const asset of mapState.milData.strategic_assets || []) {
        const isSel = mapState.selectedAsset?.id === asset.id;
        const iconLabel = asset.asset_type === "nuclear_sub" ? "🔱" : asset.asset_type === "air_nuclear" ? "✈️" : "⚓";
        const marker = L.marker([asset.lat, asset.lng], {
          icon: L.divIcon({
            className: "map-naval-icon",
            html: `<button type="button" class="map-naval-pin ${isSel ? "is-selected" : ""}" title="${escapeHtml(isKo ? asset.name_ko : asset.name)}">${asset.flag} ${iconLabel}</button>`,
            iconSize: [52, 24],
            iconAnchor: [26, 12],
          }),
        });
        marker.on("click", () => {
          mapState.selectedAsset = asset;
          mapState.selectedHotspot = null;
          mapState.selectedSeismic = null;
          setDossierMode("intel");
          renderIntelDossier();
          renderMapMarkers();
          const note = el("map-status-note");
          if (note) note.textContent = isKo && asset.name_ko ? asset.name_ko : asset.name;
        });
        marker.addTo(mapState.navalLayer);
      }
    }

    if (mapState.layersVisible.seismic && mapState.seismicLayer) {
      for (const ev of appData?.seismic_events || []) {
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
          setDossierMode("intel");
          renderIntelDossier();
          renderMapMarkers();
          const note = el("map-status-note");
          if (note) note.textContent = `M${Number(ev.mag || 0).toFixed(1)} · ${isKo && ev.watch_site_ko ? ev.watch_site_ko : ev.place}`;
        });
        marker.addTo(mapState.seismicLayer);
      }
    }

    if (mapState.layersVisible.military) {
      for (const c of mapState.milData.countries || []) {
        const isSelected = c.id === mapState.selectedCountryId || (mapState.vsMode && c.id === mapState.compareCountryId);
        const marker = L.marker([c.lat, c.lng], {
          icon: L.divIcon({
            className: "map-mil-icon",
            html: `<button type="button" class="map-mil-pin ${isSelected ? "is-selected" : ""}" title="${escapeHtml(isKo ? c.name_ko : c.name)}">${c.flag} #${c.rank}</button>`,
            iconSize: [54, 24],
            iconAnchor: [27, 12],
          }),
        });
        marker.on("click", () => {
          if (mapState.vsMode && c.id !== mapState.selectedCountryId) {
            mapState.compareCountryId = c.id;
          } else {
            mapState.selectedCountryId = c.id;
          }
          setDossierMode("military");
          renderMilitaryDossier();
          renderMapMarkers();
        });
        marker.addTo(mapState.militaryLayer);
      }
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
            <a href="${escapeHtml(seismic.url || "https://earthquake.usgs.gov/")}" target="_blank" rel="noopener noreferrer" class="signal-link">${isKo ? "USGS 공식 원문 보기 ↗" : "Official USGS Report ↗"}</a>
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

    const sigListHtml = displaySigs
      .map((s) => {
        const hasUrl = typeof s.url === "string" && /^https?:\/\//i.test(s.url);
        const titleHtml = hasUrl
          ? `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer" class="signal-link">${escapeHtml(s.title)} ↗</a>`
          : escapeHtml(s.title);
        return `
          <div class="dossier-sig-item">
            <div class="dossier-sig-meta">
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
        ${watchHtml ? `<div class="watch-tickers-row">${watchHtml}</div>` : ""}
      </div>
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
        window.WW3App?.switchTab?.("warroom");
      });
    });
  }

  function formatCompactNum(n) {
    if (n >= 1000000) return `${(n / 1000000).toFixed(2)}M`;
    if (n >= 1000) return `${Math.round(n / 1000).toLocaleString("en-US")}K`;
    return Number(n || 0).toLocaleString("en-US");
  }

  function renderMilitaryDossier() {
    const panel = el("dossier-panel-military");
    if (!panel || !mapState.milData) return;
    const isKo = getLang() === "ko";
    const countries = mapState.milData.countries || [];
    const byId = new Map(countries.map((c) => [c.id, c]));
    const a = byId.get(mapState.selectedCountryId) || countries[0];
    const b = byId.get(mapState.compareCountryId) || countries[2];
    if (!a) return;

    const flagPills = countries
      .map(
        (c) =>
          `<button type="button" class="mil-flag-btn ${c.id === a.id ? "is-active" : ""}" data-mil-pick="${escapeHtml(c.id)}">${c.flag} ${escapeHtml(c.id)}</button>`
      )
      .join("");

    const presetPills = (mapState.milData.preset_matchups || [])
      .map(
        (m) =>
          `<button type="button" class="btn-chip ${mapState.vsMode && a.id === m.a && b.id === m.b ? "is-accent" : ""}" data-mil-vs="${escapeHtml(m.a)}:${escapeHtml(m.b)}">${escapeHtml(isKo && m.label_ko ? m.label_ko : m.label)}</button>`
      )
      .join("");

    let bodyHtml = "";
    if (!mapState.vsMode) {
      const stats = [
        [isKo ? "상비군 (Active)" : "Active Troops", formatCompactNum(a.active_personnel)],
        [isKo ? "예비군 (Reserve)" : "Reserve Forces", formatCompactNum(a.reserve_personnel)],
        [isKo ? "국방 예산 (연간)" : "Defense Budget", `$${a.budget_usd_b}B`],
        [isKo ? "총 항공기 / 전투기" : "Aircraft / Fighters", `${a.aircraft_total.toLocaleString()} / ${a.fighters.toLocaleString()}`],
        [isKo ? "주력 전차 (MBT)" : "Battle Tanks", a.tanks.toLocaleString()],
        [isKo ? "해군 총 함정" : "Naval Fleet", `${a.naval_assets} (${a.carriers} CV · ${a.submarines} Sub)`],
        [isKo ? "보유 핵탄두(추정)" : "Nuclear Warheads", a.nuclear_warheads > 0 ? `☢️ ~${a.nuclear_warheads.toLocaleString()}` : isKo ? "비핵 (0)" : "Non-Nuclear (0)"],
      ];
      bodyHtml = `
        <div class="mil-profile-card">
          <div class="mil-profile-head">
            <div>
              <span class="mono-tag">RANK #${a.rank} · ${escapeHtml(isKo ? a.bloc_ko : a.bloc)}</span>
              <h3 class="dossier-title">${a.flag} ${escapeHtml(isKo ? a.name_ko : a.name)}</h3>
            </div>
            <button id="btn-toggle-vs" class="btn-chip is-accent" type="button">⚖️ ${isKo ? "1:1 VS 비교" : "1:1 VS Compare"}</button>
          </div>
          <p class="mil-cap-note">${escapeHtml(isKo ? a.key_capabilities_ko : a.key_capabilities)}</p>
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
        </div>
      `;
    } else {
      const optionsFor = (chosenId) =>
        countries
          .map((c) => `<option value="${escapeHtml(c.id)}" ${c.id === chosenId ? "selected" : ""}>${c.flag} ${escapeHtml(isKo ? c.name_ko : c.name)} (#${c.rank})</option>`)
          .join("");
      const metrics = [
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
            <strong>⚖️ ${a.flag} ${escapeHtml(a.id)} vs ${b.flag} ${escapeHtml(b.id)}</strong>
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
            <div><strong>${a.flag} ${escapeHtml(isKo ? a.name_ko : a.name)}:</strong> ${escapeHtml(isKo ? a.key_capabilities_ko : a.key_capabilities)}</div>
            <div><strong>${b.flag} ${escapeHtml(isKo ? b.name_ko : b.name)}:</strong> ${escapeHtml(isKo ? b.key_capabilities_ko : b.key_capabilities)}</div>
          </div>
        </div>
      `;
    }

    panel.innerHTML = `
      <div class="mil-picker-strip">${flagPills}</div>
      <div class="mil-presets-row">${presetPills}</div>
      ${bodyHtml}
      <p class="prep-disclosure">${escapeHtml(isKo ? mapState.milData.source_note_ko : mapState.milData.source_note)}</p>
    `;

    panel.querySelectorAll("[data-mil-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        mapState.selectedCountryId = btn.dataset.milPick;
        renderMilitaryDossier();
        renderMapMarkers();
        const picked = byId.get(mapState.selectedCountryId);
        if (picked && mapState.leafletMap) {
          mapState.leafletMap.panTo([picked.lat, picked.lng], { animate: true });
        }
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
      renderMilitaryDossier();
      renderMapMarkers();
    });
    el("mil-select-b")?.addEventListener("change", (e) => {
      mapState.compareCountryId = e.target.value;
      renderMilitaryDossier();
      renderMapMarkers();
    });
  }

  function bindMapControls() {
    document.querySelectorAll("[data-dossier-mode]").forEach((btn) => {
      btn.addEventListener("click", () => setDossierMode(btn.dataset.dossierMode));
    });
    document.querySelectorAll("[data-map-focus]").forEach((btn) => {
      btn.addEventListener("click", () => zoomToRegion(btn.dataset.mapFocus || "global"));
    });
    document.querySelectorAll("[data-map-layer]").forEach((chk) => {
      chk.addEventListener("change", () => {
        mapState.layersVisible[chk.dataset.mapLayer] = chk.checked;
        renderMapMarkers();
      });
    });
  }

  async function initMapModule() {
    bindMapControls();
    try {
      const res = await fetch(MAP_DATA_URL, { cache: "no-store" });
      if (res.ok) {
        mapState.milData = await res.json();
      }
    } catch {
      mapState.milData = null;
    }

    mapState.initialized = true;
    renderIntelDossier();
    renderMilitaryDossier();

    window.addEventListener("ww3:tabchange", (e) => {
      if (e.detail?.tab === "map") {
        window.setTimeout(() => {
          ensureLeafletMap();
          renderMapMarkers();
          renderIntelDossier();
        }, 40);
      }
    });

    window.addEventListener("ww3:statechange", () => {
      renderIntelDossier();
      renderMilitaryDossier();
      if (mapState.leafletMap) renderMapMarkers();
    });

    window.addEventListener("ww3:themechange", () => {
      updateTileTheme();
    });

    // If loaded directly on ?tab=map
    if (new URLSearchParams(window.location.search).get("tab") === "map") {
      ensureLeafletMap();
      renderMapMarkers();
    }
    window.WW3Map = { focusZone, zoomToRegion };
  }

  initMapModule();
})();
