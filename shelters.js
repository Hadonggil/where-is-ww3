(() => {
  const shelterState = {
    lat: null,
    lng: null,
    label: "",
    radius: 1000,
    categoryFilter: "ALL",
    items: [],
    map: null,
    tileLayer: null,
    overlayLayer: null,
    loading: false,
  };

  const el = (id) => document.getElementById(id);
  // Phase 2: Bearing, Offline Favorites, Official Portal
  const SAVED_KEY = "ww3_saved_shelters_v1";
  let bearingLayer = null;
  const markerByKey = new Map();

  function itemKey(item) {
    return `${String(item?.name || "").toLowerCase()}|${Number(item?.lat).toFixed(6)}|${Number(item?.lng).toFixed(6)}`;
  }

  function loadSavedShelters() {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
      return Array.isArray(raw) ? raw.slice(0, 3) : [];
    } catch {
      return [];
    }
  }

  function persistSavedShelters(list) {
    const trimmed = list.slice(0, 3);
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(trimmed));
    } catch {}
    try {
      window.dispatchEvent(new CustomEvent("ww3:sheltersaved", { detail: { count: trimmed.length } }));
    } catch {}
  }

  function isShelterSaved(item) {
    return loadSavedShelters().some((s) => s.lat === item.lat && s.lng === item.lng && s.name === item.name);
  }

  function toggleSaveShelter(item) {
    const saved = loadSavedShelters();
    const idx = saved.findIndex((s) => s.lat === item.lat && s.lng === item.lng && s.name === item.name);
    if (idx >= 0) {
      saved.splice(idx, 1);
      persistSavedShelters(saved);
      const msg = isKo() ? `"${item.name}" 저장 해제됨.` : `Removed "${item.name}" from saved.`;
      setStatus(msg);
      window.WW3App?.showToast?.(msg, "info");
    } else {
      if (saved.length >= 3) saved.shift();
      saved.push({
        name: item.name,
        group: item.group,
        kind_label_ko: item.kind_label_ko,
        kind_label_en: item.kind_label_en,
        lat: item.lat,
        lng: item.lng,
        address: item.address || null,
        maps_url: item.maps_url,
        earth_url: item.earth_url,
        osm_url: item.osm_url,
      });
      persistSavedShelters(saved);
      const msg = isKo() ? `"${item.name}" 오프라인 내 대피소에 저장됨 (${saved.length}/3).` : `Saved "${item.name}" offline (${saved.length}/3).`;
      setStatus(msg);
      window.WW3App?.showToast?.(msg, "ok");
    }
    renderSavedBox();
    renderResults();
  }

  function calcBearingDir(lat1, lng1, lat2, lng2) {
    const toRad = (d) => (d * Math.PI) / 180;
    const toDeg = (r) => (r * 180) / Math.PI;
    const dLng = toRad(lng2 - lng1);
    const y = Math.sin(dLng) * Math.cos(toRad(lat2));
    const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
    const deg = (toDeg(Math.atan2(y, x)) + 360) % 360;
    const koDirs = ["북쪽", "북동쪽", "동쪽", "남동쪽", "남쪽", "남서쪽", "서쪽", "북서쪽"];
    const enDirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    const i = Math.round(deg / 45) % 8;
    return { deg: Math.round(deg), ko: koDirs[i], en: enDirs[i] };
  }

  function drawBearingTo(lat, lng, name, distM, walkMin) {
    if (!shelterState.map || shelterState.lat == null || shelterState.lng == null) return;
    if (!bearingLayer) {
      bearingLayer = window.L.layerGroup().addTo(shelterState.map);
    }
    bearingLayer.clearLayers();
    const origin = [shelterState.lat, shelterState.lng];
    const target = [lat, lng];
    window.L.polyline([origin, target], {
      color: "#c4514b",
      weight: 2,
      dashArray: "5 5",
      opacity: 0.9,
    }).addTo(bearingLayer);

    const dir = calcBearingDir(shelterState.lat, shelterState.lng, lat, lng);
    const dLabel = distM != null ? formatDist(distM) : "";
    const wLabel = walkMin != null ? (isKo() ? ` · 도보 약 ${walkMin}분` : ` · ~${walkMin} min`) : "";
    setStatus(
      isKo()
        ? `방위 안내: ${name} → ${dir.ko} (${dir.deg}°) ${dLabel}${wLabel}`
        : `Bearing to ${name}: ${dir.en} (${dir.deg}°) ${dLabel}${wLabel}`
    );
    shelterState.map.fitBounds(window.L.latLngBounds([origin, target]), { padding: [36, 36], maxZoom: 17 });
  }

  function getOfficialPortal(lat, lng) {
    // Taiwan (check before Japan bounding box)
    if (lat >= 21.8 && lat <= 25.4 && lng >= 119.5 && lng <= 122.2) {
      return {
        label_ko: "대만 공식: 국가재해방구과기센터(NCDR) 대피·재난 포털 →",
        label_en: "Official TW Portal: NCDR Disaster & Shelter Guide →",
        url: "https://www.ncdr.nat.gov.tw/",
      };
    }
    // South Korea
    if (lat >= 33 && lat <= 38.7 && lng >= 124 && lng <= 132) {
      return {
        label_ko: "대한민국 공식: 국민재난안전포털 민방위 대피소 확인 →",
        label_en: "Official KR Portal: National Civil Defense Shelters →",
        url: "https://www.safekorea.go.kr/idsiSFK/neo/sfk/cs/contents/civil_defense/SDIJKM1402.html",
      };
    }
    // Japan
    if (lat >= 24 && lat <= 46 && lng >= 122.3 && lng <= 146) {
      return {
        label_ko: "일본 공식: 국토교통성 지정긴급피난장소·해저드맵 →",
        label_en: "Official JP Portal: Hazard Map & Evacuation Sites →",
        url: "https://disaportal.gsi.go.jp/",
      };
    }
    // Switzerland
    if (lat >= 45.8 && lat <= 47.9 && lng >= 5.9 && lng <= 10.6) {
      return {
        label_ko: "스위스 공식: 연방민방위(FOCP) 방공호 안내 →",
        label_en: "Official CH Portal: Federal Civil Protection Shelters →",
        url: "https://www.babs.admin.ch/",
      };
    }
    // Germany (BBK)
    if (lat >= 47.2 && lat <= 55.1 && lng >= 5.8 && lng <= 15.1) {
      return {
        label_ko: "독일 공식: 연방민방위청(BBK) 재난·대피 가이드 →",
        label_en: "Official DE Portal: BBK Civil Protection & Readiness →",
        url: "https://www.bbk.bund.de/EN/Home/home_node.html",
      };
    }
    // Sweden (MSB)
    if (lat >= 55.3 && lat <= 69.1 && lng >= 10.9 && lng <= 24.2) {
      return {
        label_ko: "스웨덴 공식: 민방위청(MSB) 위기 대비·대피소 안내 →",
        label_en: "Official SE Portal: MSB Civil Contingencies & Shelters →",
        url: "https://www.msb.se/en/advice-for-individuals/the-brochure-in-case-of-crisis-or-war/",
      };
    }
    // Finland (72 Hours)
    if (lat >= 59.8 && lat <= 70.1 && lng >= 20.5 && lng <= 31.6) {
      return {
        label_ko: "핀란드 공식: 72시간 시민 자립 대비(72tuntia) →",
        label_en: "Official FI Portal: 72 Hours Household Preparedness →",
        url: "https://72tuntia.fi/en/",
      };
    }
    // United Kingdom (GOV.UK Prepare)
    if (lat >= 49.8 && lat <= 60.9 && lng >= -8.6 && lng <= 1.8) {
      return {
        label_ko: "영국 공식: GOV.UK Prepare 시민 비상 대비 포털 →",
        label_en: "Official UK Portal: GOV.UK Prepare Emergency Guide →",
        url: "https://prepare.campaign.gov.uk/",
      };
    }
    // France (Georisques)
    if (lat >= 41.3 && lat <= 51.1 && lng >= -5.2 && lng <= 9.6) {
      return {
        label_ko: "프랑스 공식: Géorisques 지역 재난·대피 안내 →",
        label_en: "Official FR Portal: Géorisques Local Hazards & Safety →",
        url: "https://www.georisques.gouv.fr/",
      };
    }
    // Poland (RCB)
    if (lat >= 49.0 && lat <= 54.9 && lng >= 14.1 && lng <= 24.2) {
      return {
        label_ko: "폴란드 공식: 정부안보센터(RCB) 시민 대비 가이드 →",
        label_en: "Official PL Portal: RCB Civil Security & Alerts →",
        url: "https://www.gov.pl/web/rcb",
      };
    }
    // Ukraine (DSNS)
    if (lat >= 44.3 && lat <= 52.4 && lng >= 22.1 && lng <= 40.3) {
      return {
        label_ko: "우크라이나 공식: 국가비상사태청(DSNS) 대피 안내 →",
        label_en: "Official UA Portal: DSNS Civil Emergency Guidance →",
        url: "https://dsns.gov.ua/",
      };
    }
    // Israel (Home Front Command)
    if (lat >= 29.4 && lat <= 33.4 && lng >= 34.2 && lng <= 35.9) {
      return {
        label_ko: "이스라엘 공식: 민방위사령부(Home Front Command) 경보·대피 안내 →",
        label_en: "Official IL Portal: Home Front Command Alerts & Shelters →",
        url: "https://www.oref.org.il/eng",
      };
    }
    // Jordan (Public Security / Civil Defense)
    if (lat >= 29.1 && lat <= 33.4 && lng >= 35.9 && lng <= 39.3) {
      return {
        label_ko: "요르단 공식: 치안·민방위국(PSD) 비상 안내 →",
        label_en: "Official JO Portal: Public Security & Civil Defense (PSD) →",
        url: "https://www.psd.gov.jo/",
      };
    }
    // United Arab Emirates (NCEMA)
    if (lat >= 22.6 && lat <= 26.2 && lng >= 51.5 && lng <= 56.5) {
      return {
        label_ko: "UAE 공식: 국가비상위기재난관리청(NCEMA) 안내 →",
        label_en: "Official UAE Portal: NCEMA Emergency & Crisis Guidance →",
        url: "https://www.ncema.gov.ae/en/about-ncema.aspx",
      };
    }
    // Saudi Arabia (General Directorate of Civil Defense)
    if (lat >= 16.3 && lat <= 32.2 && lng >= 34.5 && lng <= 55.7) {
      return {
        label_ko: "사우디아라비아 공식: 민방위총국(Civil Defense) 포털 →",
        label_en: "Official SA Portal: General Directorate of Civil Defense →",
        url: "https://my.gov.sa/en/agencies/17372",
      };
    }
    // United States (FEMA / Ready.gov)
    if (lat >= 24 && lat <= 50 && lng >= -125 && lng <= -66) {
      return {
        label_ko: "미국 공식: FEMA / Ready.gov 대피소 안내 →",
        label_en: "Official US Portal: Ready.gov Shelter Guide →",
        url: "https://www.ready.gov/shelter",
      };
    }
    // Canada
    if (lat >= 41.7 && lat <= 83.1 && lng >= -141.0 && lng <= -52.6) {
      return {
        label_ko: "캐나다 공식: Get Prepared 시민 재난 대비 →",
        label_en: "Official CA Portal: Get Prepared Emergency Guide →",
        url: "https://www.getprepared.gc.ca/",
      };
    }
    // Australia
    if (lat >= -43.7 && lat <= -10.5 && lng >= 112.9 && lng <= 154.0) {
      return {
        label_ko: "호주 공식: 국가비상관리청(NEMA) 재난 대비 →",
        label_en: "Official AU Portal: NEMA Emergency Preparedness →",
        url: "https://www.nema.gov.au/",
      };
    }
    return {
      label_ko: "글로벌 공식: IFRC 국제적십자 재난 대비 안내 →",
      label_en: "Global Guide: IFRC Emergency Preparedness →",
      url: "https://www.ifrc.org/",
    };
  }

  function renderOfficialBar() {
    const bar = el("shelter-official-bar");
    if (!bar) return;
    if (shelterState.lat == null || shelterState.lng == null) {
      bar.classList.add("is-hidden");
      return;
    }
    const p = getOfficialPortal(shelterState.lat, shelterState.lng);
    bar.classList.remove("is-hidden");
    bar.innerHTML = `<span class="shelter-official-label">${isKo() ? "공식 교차 확인" : "Official Check"}</span><a href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(isKo() ? p.label_ko : p.label_en)}</a>`;
  }

  function renderSavedBox() {
    const box = el("shelter-saved-box");
    if (!box) return;
    const saved = loadSavedShelters();
    if (saved.length === 0) {
      box.classList.add("is-hidden");
      box.innerHTML = "";
      return;
    }
    box.classList.remove("is-hidden");
    box.innerHTML = `
      <div class="shelter-saved-head">
        <strong>${isKo() ? `저장된 내 대피소 (${saved.length}/3 · 오프라인 열람)` : `Saved Offline Shelters (${saved.length}/3)`}</strong>
      </div>
      <div class="shelter-saved-list">
        ${saved.map((s, i) => `
          <div class="shelter-saved-item">
            <div class="shelter-saved-info">
              <strong>${escapeHtml(s.name)}</strong>
              <span>${escapeHtml(isKo() ? (s.kind_label_ko || "대피소") : (s.kind_label_en || "SHELTER"))} · ${s.lat.toFixed(4)}, ${s.lng.toFixed(4)}</span>
            </div>
            <div class="shelter-card-actions">
              <a class="btn-chip" href="${escapeHtml(safeUrl(s.maps_url))}" target="_blank" rel="noopener noreferrer">${isKo() ? "길찾기" : "Route"}</a>
              <button type="button" class="btn-chip" data-saved-rm="${i}">${isKo() ? "삭제" : "Remove"}</button>
            </div>
          </div>`).join("")}
      </div>`;
    box.querySelectorAll("[data-saved-rm]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const list = loadSavedShelters();
        list.splice(Number(btn.dataset.savedRm), 1);
        persistSavedShelters(list);
        renderSavedBox();
        renderResults();
      });
    });
  }
  const isKo = () => (document.documentElement.lang || "en").startsWith("ko");

  function setStatus(text, isError = false, showRetry = false) {
    const node = el("shelter-status");
    if (!node) return;
    node.classList.toggle("is-error", isError);
    if (isError && showRetry && shelterState.lat != null && shelterState.lng != null) {
      node.innerHTML = `<span>${escapeHtml(text)}</span> <button type="button" class="btn-chip shelter-retry-btn" data-shelter-retry="1">${isKo() ? "다시 시도" : "Retry"}</button>`;
    } else {
      node.textContent = text;
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function safeUrl(u) {
    return typeof u === "string" && /^https?:\/\//i.test(u.trim()) ? u.trim() : "#";
  }

  function formatDist(meters) {
    if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
    return `${meters} m`;
  }

  function getTileUrl() {
    return "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  }

  function classifyElement(tags = {}) {
    if (
      tags.building === "bunker" ||
      tags.military === "bunker" ||
      tags.amenity === "civil_defence" ||
      tags.emergency === "shelter" ||
      tags.shelter_type === "bomb_shelter" ||
      tags.shelter_type === "nuclear" ||
      tags.amenity === "shelter"
    ) {
      const isHardened =
        tags.building === "bunker" ||
        tags.military === "bunker" ||
        tags.shelter_type === "bomb_shelter" ||
        tags.shelter_type === "nuclear";
      return {
        group: "shelter",
        tier: isHardened ? 1 : 2,
        ko: isHardened ? "방공호 · 벙커" : "대피시설",
        en: isHardened ? "BUNKER / HARDENED" : "SHELTER",
      };
    }
    if (
      tags.railway === "subway_entrance" || tags.railway === "station" ||
      tags.station === "subway" ||
      (tags.public_transport === "station" && (tags.location === "underground" || tags.layer === "-1"))
    ) {
      return {
        group: "underground",
        tier: 2,
        ko: "지하철 · 지하공간",
        en: "UNDERGROUND / METRO",
      };
    }
    if (tags.amenity === "hospital" || tags.amenity === "clinic" || tags.amenity === "fire_station" || tags.amenity === "police") {
      const koMap = { hospital: "응급·의료기관", clinic: "의원·클리닉", fire_station: "소방 거점", police: "경찰 거점" };
      const enMap = { hospital: "HOSPITAL", clinic: "CLINIC", fire_station: "FIRE STATION", police: "POLICE" };
      return {
        group: "emergency",
        tier: 3,
        ko: koMap[tags.amenity] || "응급 거점",
        en: enMap[tags.amenity] || "EMERGENCY HUB",
      };
    }
    if (tags.amenity === "school" || tags.amenity === "community_centre" || tags.amenity === "townhall") {
      const koMap = { school: "학교 (집결 후보)", community_centre: "커뮤니티 센터", townhall: "관공서 · 시청" };
      const enMap = { school: "SCHOOL (ASSEMBLY)", community_centre: "COMMUNITY CENTER", townhall: "CITY HALL" };
      return {
        group: "public",
        tier: 4,
        ko: koMap[tags.amenity] || "공공 거점",
        en: enMap[tags.amenity] || "PUBLIC FACILITY",
      };
    }
    return { group: "public", tier: 4, ko: "기타 거점", en: "REFUGE" };
  }

  const GROUP_META = {
    shelter: {
      ko: "방공호·대피소",
      en: "Shelter / Bunker",
      svg: `<svg class="shelter-ico-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8.2-8 9.5C7.5 20.2 4 17 4 12V6l8-3z"/></svg>`,
    },
    underground: {
      ko: "지하공간",
      en: "Underground",
      svg: `<svg class="shelter-ico-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="M5 10l7-5 7 5"/><path d="M12 9v9"/><path d="M8.5 15L12 18.5 15.5 15"/></svg>`,
    },
    emergency: {
      ko: "응급·의료",
      en: "Emergency / Medical",
      svg: `<svg class="shelter-ico-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="square" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`,
    },
    public: {
      ko: "공공 거점",
      en: "Public Hub",
      svg: `<svg class="shelter-ico-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true"><path d="M3 9l9-5 9 5"/><path d="M5 9v9M10 9v9M14 9v9M19 9v9"/><path d="M3 19h18"/></svg>`,
    },
  };

  function getGroupMeta(group) {
    return GROUP_META[group] || GROUP_META.public;
  }

  function renderMapLegend() {
    const legendEl = el("shelter-legend");
    if (!legendEl) return;
    if (shelterState.lat == null || shelterState.lng == null) {
      legendEl.classList.add("is-hidden");
      return;
    }
    const counts = { shelter: 0, underground: 0, emergency: 0, public: 0 };
    shelterState.items.forEach((it) => {
      if (counts[it.group] != null) counts[it.group] += 1;
    });
    legendEl.classList.remove("is-hidden");
    legendEl.innerHTML = Object.entries(GROUP_META)
      .map(([key, meta]) => {
        const label = isKo() ? meta.ko : meta.en;
        const active = shelterState.categoryFilter === key ? " is-active" : "";
        return `<button type="button" class="shelter-legend-item is-${key}${active}" data-legend-cat="${key}" title="${escapeHtml(label)}"><span class="shelter-legend-ico is-${key}">${meta.svg}</span><span class="shelter-legend-label">${escapeHtml(label)}</span><span class="shelter-legend-count">${counts[key]}</span></button>`;
      })
      .join("");
    legendEl.querySelectorAll("[data-legend-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.legendCat;
        shelterState.categoryFilter = shelterState.categoryFilter === key ? "ALL" : key;
        renderMap();
        renderResults();
      });
    });
  }

  function getFilteredItems() {
    if (shelterState.categoryFilter === "ALL") return shelterState.items;
    return shelterState.items.filter((item) => item.group === shelterState.categoryFilter);
  }

  function ensureMap(lat, lng) {
    const mapEl = el("shelter-map");
    if (!mapEl || typeof window.L === "undefined") return null;
    mapEl.classList.remove("is-hidden");

    if (!shelterState.map) {
      shelterState.map = window.L.map(mapEl, {
        center: [lat, lng],
        zoom: 15,
        zoomControl: true,
        attributionControl: true,
      });
      shelterState.tileLayer = window.L.tileLayer(getTileUrl(), {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap contributors",
      }).addTo(shelterState.map);
      shelterState.overlayLayer = window.L.layerGroup().addTo(shelterState.map);

      // Click anywhere on map to re-center global shelter scan and sync input
      shelterState.map.on("click", (e) => {
        if (shelterState.loading) return;
        const cLat = e.latlng.lat;
        const cLng = e.latlng.lng;
        const pinLabel = isKo()
          ? `지도 지정 (${cLat.toFixed(3)}, ${cLng.toFixed(3)})`
          : `Map pin (${cLat.toFixed(3)}, ${cLng.toFixed(3)})`;
        const input = el("shelter-area-input");
        if (input) input.value = pinLabel;
        if (typeof hideSuggestions === "function") hideSuggestions();
        queryShelters(cLat, cLng, pinLabel);
      });
    } else if (shelterState.tileLayer) {
      shelterState.tileLayer.setUrl(getTileUrl());
    }

    window.setTimeout(() => shelterState.map?.invalidateSize(), 60);
    return shelterState.map;
  }

  function focusShelterOnMap(item, opts = {}) {
    if (!item || !Number.isFinite(Number(item.lat)) || !Number.isFinite(Number(item.lng))) return;
    const { drawBearing = true, switchToAllIfHidden = true } = opts;

    if (switchToAllIfHidden && shelterState.categoryFilter !== "ALL" && item.group !== shelterState.categoryFilter) {
      shelterState.categoryFilter = "ALL";
      renderMap(true);
      renderResults();
    } else if (!shelterState.map) {
      renderMap(true);
    }

    const mapEl = el("shelter-map");
    mapEl?.scrollIntoView({ behavior: "smooth", block: "center" });

    if (drawBearing && shelterState.lat != null && shelterState.lng != null) {
      drawBearingTo(item.lat, item.lng, item.name, item.distance_m, item.walk_min);
    }

    const key = itemKey(item);
    window.setTimeout(() => {
      if (!shelterState.map) return;
      shelterState.map.invalidateSize();
      shelterState.map.setView([item.lat, item.lng], 17, { animate: true });
      const marker = markerByKey.get(key);
      if (marker) {
        marker.openPopup();
        const pinEl = marker.getElement()?.querySelector(".shelter-pin");
        if (pinEl) {
          pinEl.classList.remove("is-focused");
          void pinEl.offsetWidth;
          pinEl.classList.add("is-focused");
        }
      }
    }, 120);
  }

  function renderMap(skipFitBounds = false) {
    if (shelterState.lat == null || shelterState.lng == null) return;
    const map = ensureMap(shelterState.lat, shelterState.lng);
    if (!map || !shelterState.overlayLayer) return;

    shelterState.overlayLayer.clearLayers();
    markerByKey.clear();
    const origin = [shelterState.lat, shelterState.lng];

    window.L.circle(origin, {
      radius: shelterState.radius,
      color: "#7da2b8",
      weight: 1,
      fillColor: "#7da2b8",
      fillOpacity: 0.08,
    }).addTo(shelterState.overlayLayer);

    window.L.circleMarker(origin, {
      radius: 7,
      color: "#e6eae7",
      weight: 2,
      fillColor: "#c4514b",
      fillOpacity: 1,
    })
      .bindPopup(isKo() ? "기준 위치 (지도 클릭으로 이동 가능)" : "Reference point (click map to move)")
      .addTo(shelterState.overlayLayer);

    const visibleItems = getFilteredItems();
    const bounds = window.L.latLngBounds([origin]);

    visibleItems.forEach((item, idx) => {
      const grp = item.group in GROUP_META ? item.group : "public";
      const meta = getGroupMeta(grp);
      const typeLabel = isKo() ? item.kind_label_ko : item.kind_label_en;
      const walkText = isKo() ? `도보 약 ${item.walk_min}분` : `~${item.walk_min} min walk`;
      const extras = [];
      if (item.capacity) extras.push(isKo() ? `수용 ${item.capacity}` : `Cap. ${item.capacity}`);
      if (item.level) extras.push(isKo() ? `층 ${item.level}` : `Level ${item.level}`);
      if (item.wheelchair === "yes") extras.push(isKo() ? "휠체어 접근" : "Accessible");
      const icon = window.L.divIcon({
        className: "shelter-pin-wrap",
        html: `<span class="shelter-pin is-${grp}">${meta.svg}<span class="shelter-pin-num">${idx + 1}</span></span>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });
      const marker = window.L.marker([item.lat, item.lng], {
        icon,
        title: `${idx + 1}. ${item.name} (${typeLabel} · ${formatDist(item.distance_m)})`,
      }).addTo(shelterState.overlayLayer);

      const buildPopupHtml = () => `
        <div class="shelter-popup">
          <div class="shelter-popup-head">
            <span class="shelter-legend-ico is-${grp}">${meta.svg}</span>
            <strong>${idx + 1}. ${escapeHtml(item.name)}</strong>
          </div>
          <div class="shelter-popup-meta">
            <span>${escapeHtml(typeLabel)}</span>
            <span>·</span>
            <span>${formatDist(item.distance_m)}</span>
            <span>·</span>
            <span>${walkText}</span>
          </div>
          ${extras.length > 0 ? `<div class="shelter-popup-meta">${extras.map((x) => escapeHtml(x)).join(" · ")}</div>` : ""}
          ${item.address ? `<div class="shelter-popup-addr">${escapeHtml(item.address)}</div>` : ""}
          <div class="shelter-popup-actions">
            <button type="button" class="btn-chip" data-pop-bearing="1">${isKo() ? "방위선" : "Bearing"}</button>
            <button type="button" class="btn-chip" data-pop-save="1">${isShelterSaved(item) ? (isKo() ? "저장됨" : "Saved") : (isKo() ? "저장" : "Save")}</button>
          </div>
          <div class="shelter-popup-links">
            <a href="${escapeHtml(safeUrl(item.maps_url))}" target="_blank" rel="noopener noreferrer">${isKo() ? "구글 지도" : "Google Maps"}</a>
            <a href="${escapeHtml(safeUrl(item.earth_url))}" target="_blank" rel="noopener noreferrer">Earth 3D</a>
            <a href="${escapeHtml(safeUrl(item.osm_url))}" target="_blank" rel="noopener noreferrer">OSM</a>
          </div>
        </div>`;

      marker.bindPopup(buildPopupHtml, { maxWidth: 290, minWidth: 220, closeButton: true });
      marker.on("click", (e) => {
        if (e.originalEvent) window.L.DomEvent.stopPropagation(e.originalEvent);
        marker.openPopup();
      });
      marker.on("popupopen", (e) => {
        const popEl = e.popup?.getElement();
        if (!popEl) return;
        popEl.querySelector("[data-pop-bearing]")?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          drawBearingTo(item.lat, item.lng, item.name, item.distance_m, item.walk_min);
        });
        popEl.querySelector("[data-pop-save]")?.addEventListener("click", (ev) => {
          ev.stopPropagation();
          toggleSaveShelter(item);
          const btn = ev.currentTarget;
          if (btn) btn.textContent = isShelterSaved(item) ? (isKo() ? "저장됨" : "Saved") : (isKo() ? "저장" : "Save");
        });
      });

      markerByKey.set(itemKey(item), marker);
      bounds.extend([item.lat, item.lng]);
    });

    if (!skipFitBounds) {
      if (visibleItems.length > 0) {
        map.fitBounds(bounds, { padding: [28, 28], maxZoom: 16 });
      } else {
        map.setView(origin, 15);
      }
    }
    renderMapLegend();
  }

  function renderFilterCounts() {
    const counts = { ALL: shelterState.items.length, shelter: 0, underground: 0, emergency: 0, public: 0 };
    shelterState.items.forEach((it) => {
      if (counts[it.group] != null) counts[it.group] += 1;
    });
    document.querySelectorAll("[data-shelter-cat]").forEach((btn) => {
      const key = btn.dataset.shelterCat;
      const baseLabel = btn.dataset.baseLabel || btn.textContent.replace(/\s*\(\d+\)$/, "");
      btn.dataset.baseLabel = baseLabel;
      btn.textContent = shelterState.items.length > 0 ? `${baseLabel} (${counts[key] ?? 0})` : baseLabel;
      btn.classList.toggle("is-active", key === shelterState.categoryFilter);
    });
  }

  function renderResults() {
    const listEl = el("shelter-results");
    if (!listEl) return;

    renderFilterCounts();
    const visibleItems = getFilteredItems();

    if (visibleItems.length === 0) {
      listEl.innerHTML = `<p class="shelter-empty">${
        isKo()
          ? "선택 조건에 맞는 대피/응급 거점이 없습니다. 반경을 5km로 넓히거나 분류 필터를 '전체'로 변경해보세요."
          : "No matching refuge points found. Try expanding the radius to 5 km or switching the filter to All."
      }</p>`;
      return;
    }

    listEl.innerHTML = visibleItems
      .map((item, idx) => {
        const typeLabel = isKo() ? item.kind_label_ko : item.kind_label_en;
        const walkText = isKo() ? `도보 약 ${item.walk_min}분` : `~${item.walk_min} min walk`;
        const extras = [];
        if (item.capacity) extras.push(isKo() ? `수용 ${item.capacity}` : `Cap. ${item.capacity}`);
        if (item.level) extras.push(isKo() ? `층 ${item.level}` : `Level ${item.level}`);
        if (item.wheelchair === "yes") extras.push(isKo() ? "휠체어 접근" : "Accessible");
        if (item.address) extras.push(item.address);

        const grp = item.group in GROUP_META ? item.group : "public";
        const meta = getGroupMeta(grp);
        return `
          <article class="shelter-card is-${grp} is-clickable" data-shelter-idx="${idx}">
            <div class="shelter-card-main" role="button" tabindex="0" data-shelter-card-click="${idx}">
              <div class="shelter-card-head">
                <span class="shelter-card-ico is-${grp}" title="${escapeHtml(isKo() ? meta.ko : meta.en)}">${meta.svg}</span>
                <span class="shelter-rank">${idx + 1}</span>
                <strong class="shelter-name">${escapeHtml(item.name)}</strong>
                <span class="shelter-kind">${escapeHtml(typeLabel)}</span>
              </div>
              <div class="shelter-meta">
                <span>${formatDist(item.distance_m)}</span>
                <span>·</span>
                <span>${walkText}</span>
                ${extras.map((x) => `<span>·</span><span class="shelter-card-addr">${escapeHtml(x)}</span>`).join("")}
              </div>
            </div>
            <div class="shelter-card-actions">
              <button type="button" class="btn-chip" data-shelter-save="${idx}">${isShelterSaved(item) ? (isKo() ? "저장됨" : "Saved") : (isKo() ? "저장" : "Save")}</button>
              <button type="button" class="btn-chip" data-shelter-focus="${idx}">${isKo() ? "방위·지도" : "Bearing"}</button>
              <a class="btn-chip" href="${escapeHtml(safeUrl(item.maps_url))}" target="_blank" rel="noopener noreferrer">${isKo() ? "구글 길찾기" : "Directions"}</a>
              <a class="btn-chip" href="${escapeHtml(safeUrl(item.earth_url))}" target="_blank" rel="noopener noreferrer">Earth 3D</a>
            </div>
          </article>
        `;
      })
      .join("");

    listEl.querySelectorAll("[data-shelter-card-click]").forEach((cardMain) => {
      const openItem = () => {
        const item = visibleItems[Number(cardMain.dataset.shelterCardClick)];
        if (item) focusShelterOnMap(item);
      };
      cardMain.addEventListener("click", openItem);
      cardMain.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openItem();
        }
      });
    });

    listEl.querySelectorAll("[data-shelter-save]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const item = visibleItems[Number(btn.dataset.shelterSave)];
        if (item) toggleSaveShelter(item);
      });
    });

    listEl.querySelectorAll("[data-shelter-focus]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const item = visibleItems[Number(btn.dataset.shelterFocus)];
        if (item) focusShelterOnMap(item);
      });
    });
  }

  async function queryShelters(lat, lng, label) {
    shelterState.lat = lat;
    shelterState.lng = lng;
    shelterState.label = label || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    shelterState.loading = true;
    setStatus(
      isKo()
        ? `전 세계 OpenStreetMap 대피·응급 거점 탐색 중... (반경 ${formatDist(shelterState.radius)})`
        : `Scanning global OpenStreetMap refuge points (${formatDist(shelterState.radius)})...`
    );
    const listEl = el("shelter-results");
    if (listEl) {
      listEl.innerHTML = Array.from({ length: 3 }, () => `
        <div class="report-skeleton-card" aria-hidden="true">
          <div class="skel-line is-sm"></div>
          <div class="skel-line is-lg"></div>
          <div class="skel-line is-md"></div>
        </div>
      `).join("");
    }

    try {
      const r = shelterState.radius;
      const proxyRes = await fetch(
        `./api/shelters?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}&radius=${encodeURIComponent(r)}`
      );
      const proxyJson = await proxyRes.json().catch(() => null);
      if (!proxyRes.ok || !proxyJson?.ok) {
        const msg = proxyJson?.error || `HTTP ${proxyRes.status}`;
        throw new Error(String(msg).slice(0, 160));
      }

      const R = 6371000;
      const toRad = (deg) => (deg * Math.PI) / 180;
      const distMeters = (aLat, aLng, bLat, bLng) => {
        const dLat = toRad(bLat - aLat);
        const dLng = toRad(bLng - aLng);
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
        return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
      };

      const seen = new Set();
      let parsed = [];

      if (Array.isArray(proxyJson.items)) {
        // Normalized items returned directly by Geoapify Edge proxy
        for (const it of proxyJson.items) {
          const eLat = Number(it.lat);
          const eLng = Number(it.lng);
          if (!Number.isFinite(eLat) || !Number.isFinite(eLng)) continue;
          const name = String(it.name || (isKo() ? it.kind_label_ko : it.kind_label_en) || "Refuge").trim();
          const key = `${name.toLowerCase()}|${eLat.toFixed(4)}|${eLng.toFixed(4)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const distance_m = Number.isFinite(it.distance_m) ? Math.round(it.distance_m) : distMeters(lat, lng, eLat, eLng);
          parsed.push({
            name,
            group: it.group || "public",
            tier: Number.isFinite(it.tier) ? it.tier : 4,
            kind_label_ko: it.kind_label_ko || "공공 거점",
            kind_label_en: it.kind_label_en || "PUBLIC FACILITY",
            lat: Number(eLat.toFixed(6)),
            lng: Number(eLng.toFixed(6)),
            distance_m,
            walk_min: Math.max(1, Math.round(distance_m / 80)),
            capacity: it.capacity || null,
            level: it.level || null,
            wheelchair: it.wheelchair || null,
            address: it.address || null,
            maps_url: `https://www.google.com/maps/dir/?api=1&destination=${eLat.toFixed(6)},${eLng.toFixed(6)}&travelmode=walking`,
            earth_url: `https://earth.google.com/web/@${eLat.toFixed(6)},${eLng.toFixed(6)},80a,450d,35y,0h,45t,0r`,
            osm_url: it.osm_url || `https://www.openstreetmap.org/?mlat=${eLat.toFixed(6)}&mlon=${eLng.toFixed(6)}#map=18/${eLat.toFixed(6)}/${eLng.toFixed(6)}`,
          });
        }
      } else if (Array.isArray(proxyJson.elements)) {
        // Legacy Overpass element payload compatibility
        for (const elem of proxyJson.elements) {
          const eLat = typeof elem.lat === "number" ? elem.lat : elem.center?.lat;
          const eLng = typeof elem.lon === "number" ? elem.lon : elem.center?.lon;
          if (!Number.isFinite(eLat) || !Number.isFinite(eLng)) continue;
          const tags = elem.tags || {};
          const cls = classifyElement(tags);
          const name =
            (isKo() ? tags["name:ko"] || tags.name || tags["name:en"] : tags["name:en"] || tags.name || tags["name:ko"]) ||
            tags.ref ||
            (isKo() ? cls.ko : cls.en);
          const key = `${name.toLowerCase()}|${eLat.toFixed(4)}|${eLng.toFixed(4)}`;
          if (seen.has(key)) continue;
          seen.add(key);

          const distance_m = distMeters(lat, lng, eLat, eLng);
          const addr = [tags["addr:city"], tags["addr:district"], tags["addr:street"], tags["addr:housenumber"]]
            .filter(Boolean)
            .join(" ");

          parsed.push({
            name,
            group: cls.group,
            tier: cls.tier,
            kind_label_ko: cls.ko,
            kind_label_en: cls.en,
            lat: Number(eLat.toFixed(6)),
            lng: Number(eLng.toFixed(6)),
            distance_m,
            walk_min: Math.max(1, Math.round(distance_m / 80)),
            capacity: tags.capacity || null,
            level: tags.level || null,
            wheelchair: tags.wheelchair || null,
            address: addr || null,
            maps_url: `https://www.google.com/maps/dir/?api=1&destination=${eLat.toFixed(6)},${eLng.toFixed(6)}&travelmode=walking`,
            earth_url: `https://earth.google.com/web/@${eLat.toFixed(6)},${eLng.toFixed(6)},80a,450d,35y,0h,45t,0r`,
            osm_url: `https://www.openstreetmap.org/${elem.type}/${elem.id}`,
          });
        }
      }

      // Sort by distance first, then priority tier; keep up to 10 per category so no category is starved
      parsed.sort((a, b) => (a.distance_m - b.distance_m) || (a.tier - b.tier));
      const groupCounts = { shelter: 0, underground: 0, emergency: 0, public: 0 };
      const balanced = [];
      for (const item of parsed) {
        const g = item.group in groupCounts ? item.group : "public";
        if (groupCounts[g] >= 10) continue;
        groupCounts[g] += 1;
        balanced.push(item);
      }
      balanced.sort((a, b) => (a.distance_m - b.distance_m) || (a.tier - b.tier));
      shelterState.items = balanced;

      const warnNote = Array.isArray(proxyJson.warnings) && proxyJson.warnings.length > 0
        ? (isKo() ? ` · 일부 카테고리 조회 지연(${proxyJson.warnings.length}건)` : ` · partial timeout (${proxyJson.warnings.length})`)
        : "";
      setStatus(
        isKo()
          ? `${shelterState.label} 기준 ${shelterState.items.length}곳 확인${warnNote} · 지도를 클릭해 다른 위치도 즉시 탐색할 수 있습니다.`
          : `${shelterState.items.length} global refuge points near ${shelterState.label}${warnNote} · click anywhere on the map to re-scan.`
      );
      if (bearingLayer) bearingLayer.clearLayers();
      renderOfficialBar();
      renderMap();
      renderResults();
    } catch (err) {
      shelterState.items = [];
      renderOfficialBar();
      renderResults();
      setStatus(
        isKo()
          ? `조회 실패: ${err.message}`
          : `Lookup failed: ${err.message}`,
        true,
        true
      );
    } finally {
      shelterState.loading = false;
    }
  }

  function focusManualAreaSearch() {
    const input = el("shelter-area-input");
    if (!input) return;
    input.focus();
    input.select?.();
    input.scrollIntoView?.({ behavior: "smooth", block: "center" });
    input.classList.remove("is-attention");
    void input.offsetWidth;
    input.classList.add("is-attention");
    window.setTimeout(() => input.classList.remove("is-attention"), 1800);
  }

  function locateUser() {
    if (!navigator.geolocation) {
      setStatus(
        isKo()
          ? "이 브라우저는 위치 서비스를 지원하지 않습니다. 지역·도시명을 검색해주세요."
          : "Geolocation is not supported in this browser. Search any city or address instead.",
        true
      );
      focusManualAreaSearch();
      return;
    }
    setStatus(isKo() ? "위치 권한 확인 중..." : "Requesting location access...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        queryShelters(pos.coords.latitude, pos.coords.longitude, isKo() ? "현재 위치" : "Current location");
      },
      (err) => {
        const msg =
          err.code === 1
            ? isKo()
              ? "위치 권한이 거부되었습니다. 아래 검색창에서 도시·역명으로 전 세계 어디든 조회할 수 있습니다."
              : "Location permission denied. Search any city or station in the box below."
            : isKo()
              ? "위치를 가져오지 못했습니다. 아래 검색창에서 도시·역명을 입력해주세요."
              : "Could not determine location. Enter a city or station below.";
        setStatus(msg, true);
        focusManualAreaSearch();
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  }

  async function searchByArea() {
    const input = el("shelter-area-input");
    const q = (input?.value || "").trim();
    if (!q) {
      setStatus(isKo() ? "도시·역·지역명을 입력해주세요. (예: New York, London, Berlin, Tokyo, 서울)" : "Enter any city, district, or station worldwide (e.g. New York, London, Berlin, Tokyo).", true);
      return;
    }
    setStatus(isKo() ? `"${q}" 위치 검색 중...` : `Searching for "${q}"...`);
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = await res.json();
      if (!Array.isArray(rows) || rows.length === 0) {
        setStatus(isKo() ? "해당 지역을 찾지 못했습니다." : "Location not found.", true);
        return;
      }
      const best = rows[0];
      const lat = Number.parseFloat(best.lat);
      const lng = Number.parseFloat(best.lon);
      await queryShelters(lat, lng, best.display_name.split(",")[0].trim() || q);
    } catch (err) {
      setStatus(
        isKo() ? `지역 검색 실패: ${err.message}` : `Area search failed: ${err.message}`,
        true
      );
    }
  }

  function initShelterFinder() {
    const locateBtn = el("btn-shelter-locate");
    const areaBtn = el("btn-shelter-area-search");
    const areaInput = el("shelter-area-input");
    if (!locateBtn && !areaBtn) return;

    locateBtn?.addEventListener("click", locateUser);
    areaBtn?.addEventListener("click", searchByArea);
    areaInput?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        searchByArea();
      }
    });

    document.querySelectorAll("[data-shelter-radius]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextRadius = Number(btn.dataset.shelterRadius) || 1000;
        shelterState.radius = nextRadius;
        document.querySelectorAll("[data-shelter-radius]").forEach((b) => {
          b.classList.toggle("is-active", b === btn);
        });
        if (shelterState.lat != null && shelterState.lng != null) {
          queryShelters(shelterState.lat, shelterState.lng, shelterState.label);
        }
      });
    });

    const dlg = el("shelter-cat-dialog");
    el("btn-shelter-dialog-close")?.addEventListener("click", () => dlg?.close());
    dlg?.addEventListener("click", (e) => {
      if (e.target === dlg) dlg.close();
    });

    function buildDialogItemHtml(item, idx) {
      const typeLabel = isKo() ? item.kind_label_ko : item.kind_label_en;
      const walkText = isKo() ? `도보 약 ${item.walk_min}분` : `~${item.walk_min} min`;
      const extras = [];
      if (item.capacity) extras.push(isKo() ? `수용 ${item.capacity}` : `Cap. ${item.capacity}`);
      if (item.level) extras.push(isKo() ? `층 ${item.level}` : `Lvl ${item.level}`);
      if (item.wheelchair === "yes") extras.push(isKo() ? "휠체어" : "Accessible");
      if (item.address) extras.push(item.address);
      const grp = item.group in GROUP_META ? item.group : "public";
      const meta = getGroupMeta(grp);
      const k = itemKey(item);
      return `
        <article class="shelter-card is-${grp} is-clickable" data-dlg-card-key="${escapeHtml(k)}">
          <div class="shelter-card-main" role="button" tabindex="0" data-dlg-focus-key="${escapeHtml(k)}">
            <div class="shelter-card-head">
              <span class="shelter-card-ico is-${grp}" title="${escapeHtml(isKo() ? meta.ko : meta.en)}">${meta.svg}</span>
              <span class="shelter-rank">${idx + 1}</span>
              <strong class="shelter-name">${escapeHtml(item.name)}</strong>
              <span class="shelter-kind">${escapeHtml(typeLabel)}</span>
            </div>
            <div class="shelter-meta">
              <span>${formatDist(item.distance_m)}</span>
              <span>·</span>
              <span>${walkText}</span>
              ${extras.map((x) => `<span>·</span><span class="shelter-card-addr">${escapeHtml(x)}</span>`).join("")}
            </div>
          </div>
          <div class="shelter-card-actions">
            <button type="button" class="btn-chip" data-dlg-focus-key="${escapeHtml(k)}">${isKo() ? "지도" : "Map"}</button>
            <a class="btn-chip" href="${escapeHtml(safeUrl(item.maps_url))}" target="_blank" rel="noopener noreferrer">${isKo() ? "길찾기" : "Route"}</a>
            <a class="btn-chip" href="${escapeHtml(safeUrl(item.earth_url))}" target="_blank" rel="noopener noreferrer">Earth 3D</a>
            <a class="btn-chip" href="${escapeHtml(safeUrl(item.osm_url))}" target="_blank" rel="noopener noreferrer">OSM</a>
          </div>
        </article>`;
    }

    function openCategoryPopup(catKey) {
      if (!dlg || catKey === "ALL") return;
      const titleEl = el("shelter-dialog-title");
      const subEl = el("shelter-dialog-sub");
      const bodyEl = el("shelter-dialog-body");
      if (!titleEl || !subEl || !bodyEl) return;

      const namesKo = { shelter: "주변 방공호 · 대피소", underground: "주변 지하공간", emergency: "주변 응급 · 의료 거점", public: "주변 공공 집결 거점" };
      const namesEn = { shelter: "Nearby Bunkers & Shelters", underground: "Nearby Underground Spaces", emergency: "Nearby Emergency Hubs", public: "Nearby Public Assembly Points" };
      titleEl.textContent = isKo() ? (namesKo[catKey] || "주변 대피시설") : (namesEn[catKey] || "Nearby Refuges");

      if (shelterState.lat == null || shelterState.lng == null) {
        subEl.textContent = isKo() ? "기준 위치가 설정되지 않았습니다." : "No reference location set yet.";
        bodyEl.innerHTML = `<p class="shelter-empty">${isKo() ? "먼저 '내 위치로 찾기'를 누르거나 도시·역 이름을 검색해주세요." : "Click 'Use My Location' or search a city first."}</p>`;
        if (!dlg.open) dlg.showModal();
        return;
      }

      const matched = shelterState.items.filter((it) => it.group === catKey);
      subEl.textContent = isKo()
        ? `${shelterState.label} · 반경 ${formatDist(shelterState.radius)} · ${matched.length}곳`
        : `${shelterState.label} · ${formatDist(shelterState.radius)} radius · ${matched.length} found`;

      if (matched.length > 0) {
        bodyEl.innerHTML = matched.map((it, i) => buildDialogItemHtml(it, i)).join("");
      } else {
        const canExpand = shelterState.radius < 5000;
        const altItems = shelterState.items.filter((it) => it.group !== catKey).slice(0, 5);
        bodyEl.innerHTML = `
          <div class="shelter-dialog-empty">
            <p>${isKo()
              ? `현재 반경(${formatDist(shelterState.radius)}) 내 등록된 해당 시설이 없습니다.`
              : `No matching facilities tagged within ${formatDist(shelterState.radius)}.`}</p>
            ${canExpand ? `<button type="button" class="btn-chip shelter-locate-btn" id="btn-shelter-expand-5k">${isKo() ? "반경 5km로 확장 검색" : "Expand search to 5 km"}</button>` : ""}
          </div>
          ${altItems.length > 0 ? `<h4 class="shelter-dialog-alt-title">${isKo() ? "가장 가까운 대체 대피 · 응급 거점" : "Closest alternative refuge / emergency points"}</h4>` + altItems.map((it, i) => buildDialogItemHtml(it, i)).join("") : ""}
        `;

        el("btn-shelter-expand-5k")?.addEventListener("click", async () => {
          shelterState.radius = 5000;
          document.querySelectorAll("[data-shelter-radius]").forEach((b) => {
            b.classList.toggle("is-active", Number(b.dataset.shelterRadius) === 5000);
          });
          subEl.textContent = isKo() ? "5km 반경으로 다시 탐색 중..." : "Re-scanning within 5 km...";
          await queryShelters(shelterState.lat, shelterState.lng, shelterState.label);
          openCategoryPopup(catKey);
        });
      }

      const dlgItemsByKey = new Map(shelterState.items.map((it) => [itemKey(it), it]));
      bodyEl.querySelectorAll("[data-dlg-focus-key]").forEach((node) => {
        const go = () => {
          const item = dlgItemsByKey.get(node.dataset.dlgFocusKey);
          dlg.close();
          if (item) focusShelterOnMap(item);
        };
        node.addEventListener("click", go);
        node.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            go();
          }
        });
      });

      if (!dlg.open) dlg.showModal();
    }

    document.querySelectorAll("[data-shelter-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.shelterCat || "ALL";
        shelterState.categoryFilter = key;
        renderMap();
        renderResults();
        if (key !== "ALL") openCategoryPopup(key);
      });
    });

    function initPrepSubtabs() {
      const btns = Array.from(document.querySelectorAll("[data-prep-view]"));
      const shelterPane = el("prep-pane-shelter");
      const kitPane = el("prep-pane-kit");
      const hintEl = el("prep-view-hint");
      if (!btns.length || !shelterPane || !kitPane) return;

      const setPrepSubtab = (view) => {
        const mode = view === "shelter" ? "shelter" : "kit";
        shelterPane.classList.toggle("is-hidden", mode !== "shelter");
        kitPane.classList.toggle("is-hidden", mode !== "kit");
        btns.forEach((b) => {
          const active = b.dataset.prepView === mode;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-pressed", active ? "true" : "false");
          if (b.dataset.prepView === "shelter") {
            b.textContent = isKo() ? "주변 대피소 지도" : "Shelter Map";
          } else {
            b.textContent = isKo() ? "생존 키트 · 장비" : "Survival Kit & Gear";
          }
        });
        if (hintEl) {
          hintEl.textContent = mode === "shelter"
            ? (isKo() ? "전 세계 OpenStreetMap 기반 주변 방공호·지하공간·응급 거점 즉시 탐색" : "Scan nearby bunkers, underground transit, and emergency hubs worldwide")
            : (isKo() ? "택티컬 쿼터마스터 · 위기 단계별 생존 로드아웃 · 검증 장비 큐레이션" : "Tactical Quartermaster · Stage-matched survival loadouts & verified gear");
        }
        if (mode === "shelter" && shelterState.map) {
          window.setTimeout(() => shelterState.map?.invalidateSize(), 80);
        }
      };

      btns.forEach((b) => {
        b.addEventListener("click", () => setPrepSubtab(b.dataset.prepView));
      });

      window.setPrepSubtab = setPrepSubtab;
      const hash = (window.location.hash || "").toLowerCase();
      setPrepSubtab(hash === "#shelter" ? "shelter" : "kit");

      window.addEventListener("ww3:tabchange", (e) => {
        if (e.detail?.tab === "prep") {
          const current = shelterPane.classList.contains("is-hidden") ? "kit" : "shelter";
          setPrepSubtab(current);
        }
      });
    }

    const presetBar = el("shelter-quick-presets");
    if (presetBar && !presetBar.dataset.bound) {
      presetBar.dataset.bound = "1";
      presetBar.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-shelter-preset-lat]");
        if (!btn) return;
        const lat = Number(btn.dataset.shelterPresetLat);
        const lng = Number(btn.dataset.shelterPresetLng);
        const label = btn.dataset.shelterPresetLabel || btn.textContent || "";
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        const areaIn = el("shelter-area-input");
        if (areaIn) areaIn.value = label;
        presetBar.querySelectorAll(".filter-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
        queryShelters(lat, lng, label);
      });
    }
    const statusEl = el("shelter-status");
    if (statusEl && !statusEl.dataset.retryBound) {
      statusEl.dataset.retryBound = "1";
      statusEl.addEventListener("click", (e) => {
        if (!e.target.closest("[data-shelter-retry]")) return;
        if (shelterState.lat != null && shelterState.lng != null) {
          queryShelters(shelterState.lat, shelterState.lng, shelterState.label);
        }
      });
    }
    initPrepSubtabs();
    renderSavedBox();
    window.addEventListener("ww3:tabchange", (e) => {
      if (e.detail?.tab === "prep" && shelterState.map) {
        window.setTimeout(() => shelterState.map?.invalidateSize(), 80);
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initShelterFinder);
  } else {
    initShelterFinder();
  }
})();
