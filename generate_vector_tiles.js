const fs = require("node:fs");
const path = require("node:path");

const INPUT_GEOJSON = path.join(__dirname, "Mapspedia.geojson");
const OUTPUT_DIR = path.join(__dirname, "tiles");
const TILEJSON_PATH = path.join(__dirname, "tiles.json");
const BASE_URL = "https://bagus0630.github.io/geojson";
const EXTENT = 4096;
const BUFFER = 128;

function lonToTileXFloat(lon, z) {
  return ((lon + 180) / 360) * Math.pow(2, z);
}

function latToTileYFloat(lat, z) {
  const rad = (lat * Math.PI) / 180;
  const merc = Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI;
  return ((1 - merc) / 2) * Math.pow(2, z);
}

function lonToTileX(lon, z) {
  return Math.max(0, Math.min(Math.pow(2, z) - 1, Math.floor(lonToTileXFloat(lon, z))));
}

function latToTileY(lat, z) {
  return Math.max(0, Math.min(Math.pow(2, z) - 1, Math.floor(latToTileYFloat(lat, z))));
}

function projectToTileCoords(lon, lat, z, tx, ty) {
  const x = (lonToTileXFloat(lon, z) - tx) * EXTENT;
  const y = (latToTileYFloat(lat, z) - ty) * EXTENT;
  return [x, y];
}

// Sutherland-Hodgman polygon clipping against axis-aligned box [-BUFFER, EXTENT + BUFFER]
function clipPolygon(ring, minVal, maxVal) {
  const edges = [
    { inside: (p) => p[0] >= minVal, intersect: (a, b) => [minVal, a[1] + ((b[1] - a[1]) * (minVal - a[0])) / (b[0] - a[0])] },
    { inside: (p) => p[0] <= maxVal, intersect: (a, b) => [maxVal, a[1] + ((b[1] - a[1]) * (maxVal - a[0])) / (b[0] - a[0])] },
    { inside: (p) => p[1] >= minVal, intersect: (a, b) => [a[0] + ((b[0] - a[0]) * (minVal - a[1])) / (b[1] - a[1]), minVal] },
    { inside: (p) => p[1] <= maxVal, intersect: (a, b) => [a[0] + ((b[0] - a[0]) * (maxVal - a[1])) / (b[1] - a[1]), maxVal] },
  ];

  let output = ring.slice();
  // Remove closing point if identical to start
  if (output.length > 1 && output[0][0] === output[output.length - 1][0] && output[0][1] === output[output.length - 1][1]) {
    output.pop();
  }

  for (const edge of edges) {
    const input = output;
    output = [];
    if (input.length === 0) break;
    let s = input[input.length - 1];
    for (const e of input) {
      if (edge.inside(e)) {
        if (!edge.inside(s)) output.push(edge.intersect(s, e));
        output.push(e);
      } else if (edge.inside(s)) {
        output.push(edge.intersect(s, e));
      }
      s = e;
    }
  }
  return output;
}

// Liang-Barsky polyline segment clipping
function clipSegment(p0, p1, minVal, maxVal) {
  let t0 = 0;
  let t1 = 1;
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const checks = [
    [-dx, p0[0] - minVal],
    [dx, maxVal - p0[0]],
    [-dy, p0[1] - minVal],
    [dy, maxVal - p0[1]],
  ];
  for (const [p, q] of checks) {
    if (p === 0) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }
  return [
    [p0[0] + t0 * dx, p0[1] + t0 * dy],
    [p0[0] + t1 * dx, p0[1] + t1 * dy],
  ];
}

function clipPolyline(pts, minVal, maxVal) {
  const lines = [];
  let current = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const seg = clipSegment(pts[i], pts[i + 1], minVal, maxVal);
    if (!seg) {
      if (current.length >= 2) lines.push(current);
      current = [];
      continue;
    }
    if (current.length === 0) {
      current.push(seg[0], seg[1]);
    } else {
      const last = current[current.length - 1];
      if (Math.abs(last[0] - seg[0][0]) < 1e-6 && Math.abs(last[1] - seg[0][1]) < 1e-6) {
        current.push(seg[1]);
      } else {
        if (current.length >= 2) lines.push(current);
        current = [seg[0], seg[1]];
      }
    }
  }
  if (current.length >= 2) lines.push(current);
  return lines;
}

function dedupeRounded(pts) {
  const out = [];
  for (const [x, y] of pts) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    if (out.length === 0 || out[out.length - 1][0] !== rx || out[out.length - 1][1] !== ry) {
      out.push([rx, ry]);
    }
  }
  return out;
}

function signedArea(ring) {
  let area = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return area / 2;
}

function zigzag(n) {
  return ((n << 1) ^ (n >> 31)) >>> 0;
}

function commandInt(id, count) {
  return ((id & 0x7) | (count << 3)) >>> 0;
}

function encodeVarint(val, out) {
  let v = val >>> 0;
  while (v >= 0x80) {
    out.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  out.push(v);
}

function encodeVarint64(val, out) {
  let v = BigInt(val);
  if (v < 0n) v = BigInt.asUintN(64, v);
  while (v >= 0x80n) {
    out.push(Number(v & 0x7fn) | 0x80);
    v >>= 7n;
  }
  out.push(Number(v));
}

function encodeTag(fieldNumber, wireType, out) {
  encodeVarint((fieldNumber << 3) | wireType, out);
}

function encodeBytes(fieldNumber, bytes, out) {
  encodeTag(fieldNumber, 2, out);
  encodeVarint(bytes.length, out);
  for (let i = 0; i < bytes.length; i++) out.push(bytes[i]);
}

function encodeString(fieldNumber, str, out) {
  const buf = Buffer.from(str, "utf8");
  encodeBytes(fieldNumber, buf, out);
}

function encodePackedVarints(fieldNumber, nums, out) {
  if (nums.length === 0) return;
  const packed = [];
  for (const n of nums) encodeVarint(n, packed);
  encodeBytes(fieldNumber, packed, out);
}

function encodeValue(val) {
  const out = [];
  if (typeof val === "string") {
    encodeString(1, val, out);
  } else if (typeof val === "boolean") {
    encodeTag(7, 0, out);
    encodeVarint(val ? 1 : 0, out);
  } else if (typeof val === "number") {
    if (Number.isInteger(val)) {
      encodeTag(4, 0, out);
      encodeVarint64(val, out);
    } else {
      encodeTag(3, 1, out);
      const buf = Buffer.alloc(8);
      buf.writeDoubleLE(val, 0);
      for (let i = 0; i < 8; i++) out.push(buf[i]);
    }
  }
  return out;
}

function encodeFeatureGeometry(feature, z, tx, ty) {
  const geom = feature.geometry;
  if (!geom) return null;
  const minVal = -BUFFER;
  const maxVal = EXTENT + BUFFER;

  if (geom.type === "Point") {
    const [x, y] = projectToTileCoords(geom.coordinates[0], geom.coordinates[1], z, tx, ty);
    if (x < minVal || x > maxVal || y < minVal || y > maxVal) return null;
    const rx = Math.round(x);
    const ry = Math.round(y);
    return {
      geomType: 1,
      commands: [commandInt(1, 1), zigzag(rx), zigzag(ry)],
    };
  }

  if (geom.type === "LineString") {
    const projected = geom.coordinates.map(([lon, lat]) => projectToTileCoords(lon, lat, z, tx, ty));
    const clippedLines = clipPolyline(projected, minVal, maxVal);
    const cmds = [];
    let cx = 0;
    let cy = 0;
    let validLines = 0;
    for (const line of clippedLines) {
      const pts = dedupeRounded(line);
      if (pts.length < 2) continue;
      validLines++;
      cmds.push(commandInt(1, 1));
      cmds.push(zigzag(pts[0][0] - cx), zigzag(pts[0][1] - cy));
      cx = pts[0][0];
      cy = pts[0][1];
      cmds.push(commandInt(2, pts.length - 1));
      for (let i = 1; i < pts.length; i++) {
        cmds.push(zigzag(pts[i][0] - cx), zigzag(pts[i][1] - cy));
        cx = pts[i][0];
        cy = pts[i][1];
      }
    }
    if (validLines === 0) return null;
    return { geomType: 2, commands: cmds };
  }

  if (geom.type === "Polygon") {
    const cmds = [];
    let cx = 0;
    let cy = 0;
    let validRings = 0;

    for (let rIdx = 0; rIdx < geom.coordinates.length; rIdx++) {
      const projected = geom.coordinates[rIdx].map(([lon, lat]) => projectToTileCoords(lon, lat, z, tx, ty));
      const clipped = clipPolygon(projected, minVal, maxVal);
      if (clipped.length < 3) continue;
      let pts = dedupeRounded(clipped);
      if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) {
        pts.pop();
      }
      if (pts.length < 3) continue;

      const area = signedArea(pts);
      if (Math.abs(area) < 0.5) continue;
      // Exterior ring (index 0) must be CW (positive area in Y-down screen coords); holes CCW
      const wantClockwise = rIdx === 0;
      if ((wantClockwise && area < 0) || (!wantClockwise && area > 0)) {
        pts.reverse();
      }

      validRings++;
      cmds.push(commandInt(1, 1));
      cmds.push(zigzag(pts[0][0] - cx), zigzag(pts[0][1] - cy));
      cx = pts[0][0];
      cy = pts[0][1];
      cmds.push(commandInt(2, pts.length - 1));
      for (let i = 1; i < pts.length; i++) {
        cmds.push(zigzag(pts[i][0] - cx), zigzag(pts[i][1] - cy));
        cx = pts[i][0];
        cy = pts[i][1];
      }
      cmds.push(commandInt(7, 1)); // ClosePath
    }

    if (validRings === 0) return null;
    return { geomType: 3, commands: cmds };
  }

  return null;
}

function encodeVectorTile(layerName, features, z, tx, ty) {
  const keys = [];
  const keyMap = new Map();
  const values = [];
  const valueMap = new Map();
  const encodedFeatures = [];

  function internKey(k) {
    if (!keyMap.has(k)) {
      keyMap.set(k, keys.length);
      keys.push(k);
    }
    return keyMap.get(k);
  }

  function internValue(v) {
    const id = `${typeof v}:${String(v)}`;
    if (!valueMap.has(id)) {
      valueMap.set(id, values.length);
      values.push(v);
    }
    return valueMap.get(id);
  }

  for (let i = 0; i < features.length; i++) {
    const feature = features[i];
    const encodedGeom = encodeFeatureGeometry(feature, z, tx, ty);
    if (!encodedGeom) continue;

    const tags = [];
    const props = feature.properties || {};
    for (const [k, v] of Object.entries(props)) {
      if (v === null || v === undefined) continue;
      if (typeof v !== "string" && typeof v !== "number" && typeof v !== "boolean") continue;
      tags.push(internKey(k), internValue(v));
    }

    const featBuf = [];
    encodeTag(1, 0, featBuf);
    encodeVarint(i + 1, featBuf);
    encodePackedVarints(2, tags, featBuf);
    encodeTag(3, 0, featBuf);
    encodeVarint(encodedGeom.geomType, featBuf);
    encodePackedVarints(4, encodedGeom.commands, featBuf);
    encodedFeatures.push(featBuf);
  }

  if (encodedFeatures.length === 0) return null;

  const layerBuf = [];
  encodeTag(15, 0, layerBuf);
  encodeVarint(2, layerBuf); // version = 2
  encodeString(1, layerName, layerBuf);
  for (const f of encodedFeatures) encodeBytes(2, f, layerBuf);
  for (const k of keys) encodeString(3, k, layerBuf);
  for (const v of values) encodeBytes(4, encodeValue(v), layerBuf);
  encodeTag(5, 0, layerBuf);
  encodeVarint(EXTENT, layerBuf);

  const tileBuf = [];
  encodeBytes(3, layerBuf, tileBuf);
  return Buffer.from(tileBuf);
}

function getBounds(features) {
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  function visit(coords) {
    if (typeof coords[0] === "number") {
      minLon = Math.min(minLon, coords[0]);
      maxLon = Math.max(maxLon, coords[0]);
      minLat = Math.min(minLat, coords[1]);
      maxLat = Math.max(maxLat, coords[1]);
    } else {
      coords.forEach(visit);
    }
  }
  features.forEach((f) => f.geometry?.coordinates && visit(f.geometry.coordinates));
  return { minLon, maxLon, minLat, maxLat };
}

function main() {
  const minZoom = Number(process.argv[2] ?? 0);
  const maxZoom = Number(process.argv[3] ?? 20);
  const geojson = JSON.parse(fs.readFileSync(INPUT_GEOJSON, "utf8"));
  const features = geojson.features || [];
  const bounds = getBounds(features);

  fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });

  let totalTiles = 0;
  const samples = [];

  for (let z = minZoom; z <= maxZoom; z++) {
    const xMin = lonToTileX(bounds.minLon, z);
    const xMax = lonToTileX(bounds.maxLon, z);
    const yMin = latToTileY(bounds.maxLat, z);
    const yMax = latToTileY(bounds.minLat, z);

    let zoomCount = 0;
    for (let x = xMin; x <= xMax; x++) {
      for (let y = yMin; y <= yMax; y++) {
        const pbf = encodeVectorTile("kampus", features, z, x, y);
        if (!pbf) continue;
        const dir = path.join(OUTPUT_DIR, String(z), String(x));
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, `${y}.pbf`), pbf);
        zoomCount++;
        totalTiles++;
        if (x === Math.floor((xMin + xMax) / 2) && y === Math.floor((yMin + yMax) / 2)) {
          samples.push(`${z}/${x}/${y}.pbf`);
        }
      }
    }
    console.log(`Zoom ${String(z).padStart(2, " ")}: x[${xMin}..${xMax}] y[${yMin}..${yMax}] -> ${zoomCount} tile (.pbf)`);
  }

  const tilejson = {
    tilejson: "2.2.0",
    name: "Mapspedia Kampus VMT",
    description: `Vector Map Tile piramida tiles/{z}/{x}/{y}.pbf (z = ${minZoom}-${maxZoom}) dari Mapspedia.geojson.`,
    version: "1.0.0",
    scheme: "xyz",
    tiles: [`${BASE_URL}/tiles/{z}/{x}/{y}.pbf`],
    minzoom: minZoom,
    maxzoom: maxZoom,
    bounds: [
      Number(bounds.minLon.toFixed(6)),
      Number(bounds.minLat.toFixed(6)),
      Number(bounds.maxLon.toFixed(6)),
      Number(bounds.maxLat.toFixed(6)),
    ],
    center: [
      Number(((bounds.minLon + bounds.maxLon) / 2).toFixed(6)),
      Number(((bounds.minLat + bounds.maxLat) / 2).toFixed(6)),
      17,
    ],
    vector_layers: [
      {
        id: "kampus",
        description: "Gedung, jalur jalan, dan titik kampus dari Mapspedia.geojson",
        minzoom: minZoom,
        maxzoom: maxZoom,
        fields: {
          Gedung: "String",
          nama: "String",
          kategori: "String",
          tipe: "String",
          fill: "String",
          deskripsi: "String",
        },
      },
    ],
  };

  fs.writeFileSync(TILEJSON_PATH, JSON.stringify(tilejson, null, 2) + "\n", "utf8");
  console.log(`\nSelesai! Total ${totalTiles} tile .pbf dibuat di tiles/{z}/{x}/{y}.pbf`);
  console.log(`TileJSON disimpan ke ${TILEJSON_PATH}`);
  console.log("Contoh sample tile:", samples.filter((_, i) => i % 4 === 0 || i === samples.length - 1).join(", "));
}

main();
