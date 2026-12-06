const campusUrl = "./714240060_.geojson";

const map = L.map("map", {
  zoomControl: false,
  scrollWheelZoom: true,
  preferCanvas: true,
}).setView([-6.8733, 107.576], 17);

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 20,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
}).addTo(map);

const campusTileBounds = L.latLngBounds([-6.874764, 107.574802], [-6.871893, 107.577227]);
const rasterTilesLayer = L.tileLayer("https://bagus0630.github.io/geojson/tiles/{z}/{x}/{y}.png", {
  minZoom: 15,
  maxZoom: 19,
  bounds: campusTileBounds,
  zIndex: 2,
  attribution: "Raster Tile Pyramid (GitHub Pages)",
}).addTo(map);

const searchInput = document.querySelector("#map-search");
const searchResults = document.querySelector("#search-results");
const statusMessage = document.querySelector("#status-message");
const statusDot = document.querySelector("#status-dot");
const exploreTitle = document.querySelector("#explore-title");
const exploreCopy = document.querySelector("#explore-copy");
const buildingCount = document.querySelector("#building-count");
const roadCount = document.querySelector("#road-count");
const roadsToggle = document.querySelector("#roads-toggle");
const buildingsToggle = document.querySelector("#buildings-toggle");
const tilesToggle = document.querySelector("#tiles-toggle");
const tileZoomInfo = document.querySelector("#tile-zoom-info");
const routeStartInput = document.querySelector("#route-start-input");
const routeEndInput = document.querySelector("#route-end-input");
const routeMessage = document.querySelector("#route-message");
const findRouteButton = document.querySelector("#find-route");
let roadsLayer;
let buildingsLayer;
let buildingShapesLayer;
let buildingLabelsLayer;
let namedBuildings = [];
let selectedBuildingLayers = [];
let locationMarker;
let routeLayer;
let startMarker;
let endMarker;
let routeStart;
let routeEnd;
let pointSelection;
let routeRequest;

function setStatus(message, state = "ready") {
  statusMessage.textContent = message;
  statusDot.classList.toggle("is-error", state === "error");
  statusDot.classList.toggle("is-loading", state === "loading");
}

function searchBuildings(query) {
  const normalizedQuery = query.trim().toLocaleLowerCase("id");
  if (!normalizedQuery) return [];

  return namedBuildings
    .filter(({ name }) => name.toLocaleLowerCase("id").includes(normalizedQuery))
    .slice(0, 7);
}

function renderSearchResults(results) {
  searchResults.replaceChildren();
  if (results.length === 0) {
    const empty = document.createElement("p");
    empty.className = "search-empty";
    empty.textContent = "Nama gedung tidak ditemukan.";
    searchResults.append(empty);
    searchResults.hidden = false;
    return;
  }

  for (const building of results) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "search-result";
    button.setAttribute("role", "option");
    button.innerHTML = '<span class="result-icon" aria-hidden="true">↗</span>';
    const copy = document.createElement("span");
    copy.className = "result-copy";
    const name = document.createElement("strong");
    name.textContent = building.name;
    const detail = document.createElement("small");
    detail.textContent = "Gedung kampus";
    copy.append(name, detail);
    button.append(copy);
    button.addEventListener("click", () => selectBuilding(building));
    searchResults.append(button);
  }
  searchResults.hidden = false;
}

function selectBuilding(building) {
  searchInput.value = building.name;
  searchResults.hidden = true;
  exploreTitle.textContent = building.name;
  exploreCopy.textContent = "Gedung ditemukan pada peta kampus.";
  if (!buildingsToggle.checked) {
    buildingsToggle.checked = true;
    buildingsLayer.addTo(map);
  }
  selectedBuildingLayers.forEach((layer) => {
    layer.closePopup();
    buildingShapesLayer.resetStyle(layer);
  });
  selectedBuildingLayers = building.layers;
  selectedBuildingLayers.forEach((layer) => {
    layer.setStyle({ color: "#2868c7", weight: 3, fillColor: "#74a7f5", fillOpacity: 0.7 });
    layer.bringToFront();
  });
  const bounds = L.latLngBounds([]);
  selectedBuildingLayers.forEach((layer) => bounds.extend(layer.getBounds()));
  if (bounds.isValid()) map.flyToBounds(bounds, { padding: [90, 90], maxZoom: 19 });
  selectedBuildingLayers[0].openPopup();
}

function escapeHtml(value) {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

function createRouteMarker(label, className) {
  return L.divIcon({
    className: "route-marker-wrapper",
    html: `<span class="route-marker ${className}">${label}</span>`,
    iconSize: [34, 42],
    iconAnchor: [17, 38],
  });
}

function setRoutePoint(which, latlng) {
  if (routeRequest) {
    routeRequest.abort();
    routeRequest = undefined;
  }
  const point = L.latLng(latlng);
  const marker = L.marker(point, {
    icon: which === "start"
      ? createRouteMarker("A", "route-marker-start")
      : createRouteMarker("B", "route-marker-end"),
    keyboard: true,
    title: which === "start" ? "Titik berangkat" : "Titik tujuan",
  });
  if (which === "start") {
    routeStart = point;
    if (startMarker) map.removeLayer(startMarker);
    startMarker = marker.addTo(map);
    routeStartInput.value = `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`;
  } else {
    routeEnd = point;
    if (endMarker) map.removeLayer(endMarker);
    endMarker = marker.addTo(map);
    routeEndInput.value = `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}`;
  }
  findRouteButton.disabled = !routeStart || !routeEnd;
  if (routeLayer) {
    map.removeLayer(routeLayer);
    routeLayer = undefined;
  }
  findRouteButton.disabled = !routeStart || !routeEnd;
  routeMessage.textContent = routeStart && routeEnd
    ? "Titik siap. Tekan Cari rute untuk melihat petunjuk jalan."
    : "Pilih titik berangkat dan tujuan pada peta.";
  routeMessage.classList.remove("is-error");
  setStatus(which === "start" ? "Titik berangkat telah ditandai" : "Titik tujuan telah ditandai");
}

function activatePointSelection(which) {
  pointSelection = which;
  document.querySelectorAll(".pick-point").forEach((button) => {
    const active = button.id === `pick-${which}`;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  routeMessage.textContent = `Klik peta untuk menentukan titik ${which === "start" ? "berangkat" : "tujuan"}.`;
  routeMessage.classList.remove("is-error");
  map.getContainer().classList.add("is-picking-point");
  map.closePopup();
}

async function findRoute() {
  if (!routeStart || !routeEnd) return;
  if (routeRequest) routeRequest.abort();
  routeRequest = new AbortController();
  const request = routeRequest;
  if (routeLayer) {
    map.removeLayer(routeLayer);
    routeLayer = undefined;
  }
  routeMessage.textContent = "Sedang mencari rute berkendara…";
  routeMessage.classList.remove("is-error");
  findRouteButton.disabled = true;

  const coordinates = `${routeStart.lng},${routeStart.lat};${routeEnd.lng},${routeEnd.lat}`;
  const url = `https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=full&geometries=geojson&steps=false`;
  try {
    const response = await fetch(url, { signal: request.signal });
    if (!response.ok) throw new Error("Layanan pencarian rute tidak tersedia.");
    const data = await response.json();
    if (data.code !== "Ok" || !Array.isArray(data.routes) || !data.routes[0]?.geometry?.coordinates) {
      throw new Error("Rute berkendara tidak ditemukan untuk kedua titik tersebut.");
    }
    if (routeRequest !== request) return;

    const route = data.routes[0];
    routeLayer = L.layerGroup();
    L.geoJSON(route.geometry, {
      style: { color: "#fff", weight: 9, opacity: 0.9, lineCap: "round", lineJoin: "round" },
    }).addTo(routeLayer);
    L.geoJSON(route.geometry, {
      style: { color: "#1c55d9", weight: 5, opacity: 1, lineCap: "round", lineJoin: "round" },
    }).addTo(routeLayer);
    routeLayer.addTo(map);
    const bounds = L.latLngBounds([routeStart, routeEnd]);
    routeLayer.getLayers().forEach((layer) => {
      if (typeof layer.getBounds === "function") bounds.extend(layer.getBounds());
    });
    map.fitBounds(bounds, { padding: [70, 70], maxZoom: 17 });

    const distance = route.distance >= 1000
      ? `${(route.distance / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} km`
      : `${Math.round(route.distance).toLocaleString("id-ID")} m`;
    const minutes = Math.round(route.duration / 60);
    const duration = minutes >= 60
      ? `${Math.floor(minutes / 60)} jam ${minutes % 60} menit`
      : `${minutes} menit`;
    routeMessage.textContent = `Rute berkendara · ${distance} · sekitar ${duration}.`;
    setStatus("Rute berhasil ditemukan");
  } catch (error) {
    if (error.name === "AbortError") return;
    console.error("Gagal mencari rute:", error);
    routeMessage.textContent = error.message || "Rute gagal dicari. Coba lagi.";
    routeMessage.classList.add("is-error");
    setStatus("Rute gagal dicari. Periksa koneksi internet.", "error");
  } finally {
    if (routeRequest === request) {
      routeRequest = undefined;
      findRouteButton.disabled = !routeStart || !routeEnd;
    }
  }
}

async function loadMapData() {
  setStatus("Memuat data peta…", "loading");
  try {
    const campusResponse = await fetch(campusUrl);
    if (!campusResponse.ok) {
      throw new Error("Berkas GeoJSON tidak dapat dimuat.");
    }
    const campusData = await campusResponse.json();
    if (!Array.isArray(campusData.features)) {
      throw new Error("Format data GeoJSON tidak valid.");
    }

    const campusPathsLayer = L.geoJSON(campusData, {
      filter: (feature) => feature.geometry?.type === "LineString",
      style: {
        color: "#a88863",
        weight: 3,
        opacity: 0.9,
        lineCap: "round",
        lineJoin: "round",
      },
    });
    roadsLayer = campusPathsLayer;

    buildingLabelsLayer = L.layerGroup();
    buildingShapesLayer = L.geoJSON(campusData, {
      filter: (feature) => feature.geometry?.type === "Polygon",
      style: (feature) => ({
        color: "#fff",
        weight: 2,
        opacity: 1,
        fillColor: feature.properties?.fill || "#78a9ed",
        fillOpacity: 0.48,
        lineJoin: "round",
      }),
      onEachFeature(feature, layer) {
        const name = feature.properties?.Gedung;
        if (typeof name !== "string" || !name.trim()) return;
        const normalizedName = name.trim();
        layer.bindPopup(`<strong>${escapeHtml(normalizedName)}</strong>`);
        namedBuildings.push({ name: normalizedName, feature, layers: [layer] });

        const labelIcon = L.divIcon({
          className: "building-label-wrapper",
          html: `<span class="building-label">${escapeHtml(normalizedName)}</span>`,
          iconSize: [0, 0],
        });
        const center = layer.getBounds().getCenter();
        L.marker(center, { icon: labelIcon, keyboard: false, interactive: false })
          .addTo(buildingLabelsLayer);
      },
    });
    buildingsLayer = L.layerGroup([buildingShapesLayer, buildingLabelsLayer]);

    roadsLayer.addTo(map);
    buildingsLayer.addTo(map);

    const campusPathCount = campusData.features.filter(
      (feature) => feature.geometry?.type === "LineString",
    ).length;
    roadCount.textContent = `${campusPathCount.toLocaleString("id-ID")} jalur kampus`;
    buildingCount.textContent = `${namedBuildings.length.toLocaleString("id-ID")} gedung`;
    const bounds = buildingShapesLayer.getBounds().isValid()
      ? buildingShapesLayer.getBounds()
      : campusPathsLayer.getBounds();
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [48, 48] });
    updateBuildingLabelVisibility();
    setStatus("Peta kampus siap dijelajahi");
  } catch (error) {
    console.error("Gagal memuat data peta:", error);
    setStatus("Data peta gagal dimuat. Coba muat ulang halaman.", "error");
    exploreTitle.textContent = "Peta belum tersedia";
    exploreCopy.textContent = "Pastikan berkas GeoJSON tersedia, lalu muat ulang halaman.";
  }
}

function updateBuildingLabelVisibility() {
  if (!buildingLabelsLayer) return;
  const visible = map.getZoom() >= 19;
  buildingLabelsLayer.eachLayer((layer) => {
    const element = layer.getElement();
    if (element) element.classList.toggle("is-hidden", !visible);
  });
}

map.on("click", (event) => {
  if (!pointSelection) return;
  const selectedPoint = pointSelection;
  pointSelection = undefined;
  map.getContainer().classList.remove("is-picking-point");
  document.querySelectorAll(".pick-point").forEach((button) => {
    button.classList.remove("is-active");
    button.setAttribute("aria-pressed", "false");
  });
  setRoutePoint(selectedPoint, event.latlng);
});
function updateTileZoomInfo() {
  if (!tileZoomInfo) return;
  const z = map.getZoom();
  const center = map.getCenter();
  const n = Math.pow(2, z);
  const x = Math.floor(((center.lng + 180) / 360) * n);
  const rad = (center.lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
  const inRange = z >= 15 && z <= 19;
  tileZoomInfo.textContent = inRange
    ? `Zoom ${z} · ${z}/${x}/${y}.png`
    : `Zoom ${z} (tile aktif di z15–z19)`;
}

map.on("zoomend moveend", updateTileZoomInfo);
map.on("zoomend", updateBuildingLabelVisibility);

document.querySelector("#pick-start").addEventListener("click", () => activatePointSelection("start"));
document.querySelector("#pick-end").addEventListener("click", () => activatePointSelection("end"));
findRouteButton.addEventListener("click", findRoute);
document.querySelector("#clear-route").addEventListener("click", () => {
  if (routeRequest) routeRequest.abort();
  routeRequest = undefined;
  pointSelection = undefined;
  document.querySelectorAll(".pick-point").forEach((button) => {
    button.classList.remove("is-active");
    button.setAttribute("aria-pressed", "false");
  });
  map.getContainer().classList.remove("is-picking-point");
  [routeLayer, startMarker, endMarker].forEach((layer) => {
    if (layer) map.removeLayer(layer);
  });
  routeLayer = undefined;
  startMarker = undefined;
  endMarker = undefined;
  routeStart = undefined;
  routeEnd = undefined;
  routeStartInput.value = "";
  routeEndInput.value = "";
  findRouteButton.disabled = true;
  routeMessage.textContent = "Pilih titik berangkat dan tujuan pada peta.";
  routeMessage.classList.remove("is-error");
  setStatus("Titik dan rute dihapus");
});

searchInput.addEventListener("input", () => {
  const query = searchInput.value.trim();
  if (!query) {
    searchResults.hidden = true;
    exploreTitle.textContent = "Jelajahi peta";
    exploreCopy.textContent = "Cari gedung atau pilih titik untuk memulai perjalanan.";
    selectedBuildingLayers.forEach((layer) => {
      layer.closePopup();
      buildingShapesLayer.resetStyle(layer);
    });
    selectedBuildingLayers = [];
    return;
  }
  exploreTitle.textContent = "Hasil pencarian";
  exploreCopy.textContent = `Mencari gedung dengan nama “${query}”.`;
  renderSearchResults(searchBuildings(query));
});

searchInput.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    searchInput.value = "";
    searchResults.hidden = true;
    searchInput.blur();
  }
  if (event.key === "Enter") {
    const firstResult = searchBuildings(searchInput.value)[0];
    if (firstResult) selectBuilding(firstResult);
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchInput.focus();
  }
});

tilesToggle?.addEventListener("change", () => {
  if (tilesToggle.checked) rasterTilesLayer.addTo(map);
  else map.removeLayer(rasterTilesLayer);
});

roadsToggle.addEventListener("change", () => {
  if (!roadsLayer) return;
  if (roadsToggle.checked) roadsLayer.addTo(map);
  else map.removeLayer(roadsLayer);
});

buildingsToggle.addEventListener("change", () => {
  if (!buildingsLayer) return;
  if (buildingsToggle.checked) buildingsLayer.addTo(map);
  else map.removeLayer(buildingsLayer);
});

document.querySelector("#locate-button").addEventListener("click", () => {
  if (!navigator.geolocation) {
    setStatus("Lokasi tidak didukung oleh browser ini.", "error");
    return;
  }
  setStatus("Mencari lokasi…", "loading");
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      const position = [coords.latitude, coords.longitude];
      map.flyTo(position, 16);
      if (locationMarker) map.removeLayer(locationMarker);
      locationMarker = L.circleMarker(position, {
        radius: 8,
        color: "#fff",
        weight: 3,
        fillColor: "#3975dc",
        fillOpacity: 1,
      }).addTo(map).bindPopup("Lokasi Anda").openPopup();
      setStatus("Lokasi berhasil ditemukan");
    },
    (error) => {
      const message = error.code === error.PERMISSION_DENIED
        ? "Izin lokasi ditolak."
        : "Lokasi tidak dapat ditemukan.";
      setStatus(message, "error");
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
  );
});

document.querySelector("#close-sidebar").addEventListener("click", () => {
  document.querySelector(".app-shell").classList.add("sidebar-collapsed");
  window.setTimeout(() => map.invalidateSize(), 220);
});

document.querySelector("#open-sidebar").addEventListener("click", () => {
  document.querySelector(".app-shell").classList.remove("sidebar-collapsed");
  window.setTimeout(() => map.invalidateSize(), 220);
});

L.control.zoom({ position: "bottomright" }).addTo(map);
updateTileZoomInfo();
loadMapData();