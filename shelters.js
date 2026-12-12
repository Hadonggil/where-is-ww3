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
  const isKo = () => (document.documentElement.lang || "en").startsWith("ko");

  function setStatus(text, isError = false) {
    const node = el("shelter-status");
    if (!node) return;
    node.textContent = text;
    node.classList.toggle("is-error", isError);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatDist(meters) {
    if (meters >= 1000) return `${(meters / 1000).toFixed(2)} km`;
    return `${meters} m`;
  }

  function getTileUrl() {
    const theme = document.documentElement.getAttribute("data-theme") || "dark";
    return theme === "light"
      ? "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
      : "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png";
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
      tags.railway === "subway_entrance" ||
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
    if (tags.amenity === "hospital" || tags.amenity === "fire_station" || tags.amenity === "police") {
      const koMap = { hospital: "응급·의료기관", fire_station: "소방 거점", police: "경찰 거점" };
      const enMap = { hospital: "HOSPITAL", fire_station: "FIRE STATION", police: "POLICE" };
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
        subdomains: "abcd",
        attribution: "&copy; OpenStreetMap &copy; CARTO",
      }).addTo(shelterState.map);
      shelterState.overlayLayer = window.L.layerGroup().addTo(shelterState.map);

      // Click anywhere on map to re-center global shelter scan
      shelterState.map.on("click", (e) => {
        if (shelterState.loading) return;
        const cLat = e.latlng.lat;
        const cLng = e.latlng.lng;
        queryShelters(cLat, cLng, isKo() ? `지도 지정 (${cLat.toFixed(3)}, ${cLng.toFixed(3)})` : `Map pin (${cLat.toFixed(3)}, ${cLng.toFixed(3)})`);
      });
    } else if (shelterState.tileLayer) {
      shelterState.tileLayer.setUrl(getTileUrl());
    }

    window.setTimeout(() => shelterState.map?.invalidateSize(), 60);
    return shelterState.map;
  }

  function renderMap() {
    if (shelterState.lat == null || shelterState.lng == null) return;
    const map = ensureMap(shelterState.lat, shelterState.lng);
    if (!map || !shelterState.overlayLayer) return;

    shelterState.overlayLayer.clearLayers();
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
      const icon = window.L.divIcon({
        className: "shelter-pin-wrap",
        html: `<span class="shelter-pin is-${escapeHtml(item.group)}">${idx + 1}</span>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      const marker = window.L.marker([item.lat, item.lng], { icon }).addTo(shelterState.overlayLayer);
      marker.bindPopup(
        `<div class="shelter-popup">
          <strong>${idx + 1}. ${escapeHtml(item.name)}</strong><br/>
          <span>${escapeHtml(isKo() ? item.kind_label_ko : item.kind_label_en)} · ${formatDist(item.distance_m)}</span>
          <div class="shelter-popup-links">
            <a href="${escapeHtml(item.maps_url)}" target="_blank" rel="noopener noreferrer">${isKo() ? "구글 지도" : "Google Maps"}</a>
            <a href="${escapeHtml(item.earth_url)}" target="_blank" rel="noopener noreferrer">Earth 3D</a>
            <a href="${escapeHtml(item.osm_url)}" target="_blank" rel="noopener noreferrer">OSM</a>
          </div>
        </div>`
      );
      bounds.extend([item.lat, item.lng]);
    });

    if (visibleItems.length > 0) {
      map.fitBounds(bounds, { padding: [28, 28], maxZoom: 16 });
    } else {
      map.setView(origin, 15);
    }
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
          ? "선택 조건에 맞는 대피/응급 거점이 없습니다. 반경을 2km로 넓히거나 분류 필터를 '전체'로 변경해보세요."
          : "No matching refuge points found. Try expanding the radius to 2 km or switching the filter to All."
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

        return `
          <article class="shelter-card is-${escapeHtml(item.group)}" data-shelter-idx="${idx}">
            <div class="shelter-card-main">
              <div class="shelter-card-head">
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
              <button type="button" class="btn-chip" data-shelter-focus="${idx}">${isKo() ? "지도 표시" : "Locate"}</button>
              <a class="btn-chip" href="${escapeHtml(item.maps_url)}" target="_blank" rel="noopener noreferrer">${isKo() ? "구글 길찾기" : "Directions"}</a>
              <a class="btn-chip" href="${escapeHtml(item.earth_url)}" target="_blank" rel="noopener noreferrer">Earth 3D</a>
            </div>
          </article>
        `;
      })
      .join("");

    listEl.querySelectorAll("[data-shelter-focus]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.shelterFocus);
        const item = visibleItems[idx];
        if (!item || !shelterState.map) return;
        shelterState.map.setView([item.lat, item.lng], 17, { animate: true });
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

    try {
      const r = shelterState.radius;
      const overpassQuery = `[out:json][timeout:14];(nwr(around:${r},${lat},${lng})["amenity"="civil_defence"];nwr(around:${r},${lat},${lng})["emergency"="shelter"];nwr(around:${r},${lat},${lng})["amenity"="shelter"];nwr(around:${r},${lat},${lng})["building"="bunker"];nwr(around:${r},${lat},${lng})["military"="bunker"];node(around:${r},${lat},${lng})["railway"="subway_entrance"];nwr(around:${r},${lat},${lng})["station"="subway"];nwr(around:${r},${lat},${lng})["amenity"="hospital"];nwr(around:${r},${lat},${lng})["amenity"="fire_station"];nwr(around:${r},${lat},${lng})["amenity"="police"];nwr(around:${r},${lat},${lng})["amenity"="community_centre"];nwr(around:${r},${lat},${lng})["amenity"="townhall"];nwr(around:${r},${lat},${lng})["amenity"="school"];);out center 100;`;
      const endpoints = [
        "https://overpass-api.de/api/interpreter",
        "https://overpass.kumi.systems/api/interpreter",
      ];
      let data = null;
      let lastErr = null;
      for (const ep of endpoints) {
        try {
          const res = await fetch(ep, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
            body: `data=${encodeURIComponent(overpassQuery)}`,
          });
          if (!res.ok) {
            lastErr = new Error(`HTTP ${res.status}`);
            continue;
          }
          data = await res.json();
          break;
        } catch (e) {
          lastErr = e;
        }
      }
      if (!data) throw lastErr || new Error("Overpass unavailable");

      const R = 6371000;
      const toRad = (deg) => (deg * Math.PI) / 180;
      const distMeters = (aLat, aLng, bLat, bLng) => {
        const dLat = toRad(bLat - aLat);
        const dLng = toRad(bLng - aLng);
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
        return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
      };

      const seen = new Set();
      const parsed = [];
      for (const elem of Array.isArray(data.elements) ? data.elements : []) {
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

      // Sort by distance first, then priority tier
      parsed.sort((a, b) => (a.distance_m - b.distance_m) || (a.tier - b.tier));
      shelterState.items = parsed.slice(0, 20);
      setStatus(
        isKo()
          ? `${shelterState.label} 기준 ${shelterState.items.length}곳 확인 · 지도를 클릭해 다른 위치도 즉시 탐색할 수 있습니다.`
          : `${shelterState.items.length} global refuge points near ${shelterState.label} · click anywhere on the map to re-scan.`
      );
      renderMap();
      renderResults();
    } catch (err) {
      shelterState.items = [];
      renderResults();
      setStatus(
        isKo()
          ? `조회 실패: 잠시 후 다시 시도해주세요. (${err.message})`
          : `Lookup failed: please retry shortly. (${err.message})`,
        true
      );
    } finally {
      shelterState.loading = false;
    }
  }

  function locateUser() {
    if (!navigator.geolocation) {
      setStatus(
        isKo()
          ? "이 브라우저는 위치 서비스를 지원하지 않습니다. 지역·도시명을 검색해주세요."
          : "Geolocation is not supported in this browser. Search any city or address instead.",
        true
      );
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
              ? "위치 권한이 거부되었습니다. 도시·역명 검색으로 전 세계 어디든 조회할 수 있습니다."
              : "Location permission denied. Search any city or station worldwide."
            : isKo()
              ? "위치를 가져오지 못했습니다. 도시·역명 검색을 이용해주세요."
              : "Could not determine location. Use global area search instead.";
        setStatus(msg, true);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  }

  async function searchByArea() {
    const input = el("shelter-area-input");
    const q = (input?.value || "").trim();
    if (!q) {
      setStatus(isKo() ? "도시·역·동 이름을 입력해주세요. (예: 파주, Tokyo, London, Kyiv)" : "Enter any city, district, or station (e.g. Tokyo, London, Kyiv, Seoul).", true);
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

    document.querySelectorAll("[data-shelter-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        shelterState.categoryFilter = btn.dataset.shelterCat || "ALL";
        renderMap();
        renderResults();
      });
    });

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
