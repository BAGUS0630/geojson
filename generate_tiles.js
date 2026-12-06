const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

const INPUT_GEOJSON = path.join(__dirname, "714240060_.geojson");
const OUTPUT_DIR = path.join(__dirname, "tiles");
const MIN_ZOOM = 15;
const MAX_ZOOM = 19;
const TILE_SIZE = 256;
const SS = 2; // 2x supersampling for anti-aliased rendering
const RENDER_SIZE = TILE_SIZE * SS;

function lonToWorldX(lon, z) {
  return ((lon + 180) / 360) * Math.pow(2, z) * TILE_SIZE;
}

function latToWorldY(lat, z) {
  const rad = (lat * Math.PI) / 180;
  const merc = Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI;
  return ((1 - merc) / 2) * Math.pow(2, z) * TILE_SIZE;
}

function parseColor(value, fallback = [120, 169, 237, 255]) {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (trimmed.startsWith("#")) {
    const hex = trimmed.slice(1);
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16),
        255,
      ];
    }
    if (hex.length === 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
        255,
      ];
    }
  }
  const rgbaMatch = trimmed.match(
    /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9.]+))?\s*\)$/i
  );
  if (rgbaMatch) {
    const a = rgbaMatch[4] !== undefined ? Math.round(parseFloat(rgbaMatch[4]) * 255) : 255;
    return [Number(rgbaMatch[1]), Number(rgbaMatch[2]), Number(rgbaMatch[3]), Math.max(0, Math.min(255, a))];
  }
  return fallback;
}

function blendPixel(buf, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= RENDER_SIZE || y >= RENDER_SIZE || a <= 0) return;
  const idx = (y * RENDER_SIZE + x) * 4;
  if (a >= 255 || buf[idx + 3] === 0) {
    buf[idx] = r;
    buf[idx + 1] = g;
    buf[idx + 2] = b;
    buf[idx + 3] = a;
    return;
  }
  const srcA = a / 255;
  const dstA = buf[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  buf[idx] = Math.round((r * srcA + buf[idx] * dstA * (1 - srcA)) / outA);
  buf[idx + 1] = Math.round((g * srcA + buf[idx + 1] * dstA * (1 - srcA)) / outA);
  buf[idx + 2] = Math.round((b * srcA + buf[idx + 2] * dstA * (1 - srcA)) / outA);
  buf[idx + 3] = Math.round(outA * 255);
}

function fillCircle(buf, cx, cy, radius, color) {
  const [r, g, b, a] = color;
  const r2 = radius * radius;
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(RENDER_SIZE - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(RENDER_SIZE - 1, Math.ceil(cy + radius));
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= r2) {
        blendPixel(buf, x, y, r, g, b, a);
      }
    }
  }
}

function drawThickLine(buf, x0, y0, x1, y1, width, color) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist * 1.5));
  const radius = width / 2;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    fillCircle(buf, x0 + dx * t, y0 + dy * t, radius, color);
  }
}

function fillPolygon(buf, rings, color) {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const ring of rings) {
    for (const [, y] of ring) {
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const yStart = Math.max(0, Math.floor(minY));
  const yEnd = Math.min(RENDER_SIZE - 1, Math.ceil(maxY));
  if (yStart > yEnd) return;

  const [r, g, b, a] = color;
  for (let y = yStart; y <= yEnd; y++) {
    const py = y + 0.5;
    const intersections = [];
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if ((yi <= py && yj > py) || (yj <= py && yi > py)) {
          const x = xi + ((py - yi) * (xj - xi)) / (yj - yi);
          intersections.push(x);
        }
      }
    }
    intersections.sort((p, q) => p - q);
    for (let k = 0; k + 1 < intersections.length; k += 2) {
      const xStart = Math.max(0, Math.ceil(intersections[k] - 0.5));
      const xEnd = Math.min(RENDER_SIZE - 1, Math.floor(intersections[k + 1] - 0.5));
      for (let x = xStart; x <= xEnd; x++) {
        blendPixel(buf, x, y, r, g, b, a);
      }
    }
  }
}

function downsample2x(hiRes) {
  const out = Buffer.alloc(TILE_SIZE * TILE_SIZE * 4);
  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const sx = x * 2;
      const sy = y * 2;
      const i00 = (sy * RENDER_SIZE + sx) * 4;
      const i10 = (sy * RENDER_SIZE + sx + 1) * 4;
      const i01 = ((sy + 1) * RENDER_SIZE + sx) * 4;
      const i11 = ((sy + 1) * RENDER_SIZE + sx + 1) * 4;
      const outIdx = (y * TILE_SIZE + x) * 4;
      for (let c = 0; c < 4; c++) {
        out[outIdx + c] = Math.round((hiRes[i00 + c] + hiRes[i10 + c] + hiRes[i01 + c] + hiRes[i11 + c]) / 4);
      }
    }
  }
  return out;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePNG(rgba, width, height) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type None
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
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

  for (const feature of features) {
    if (feature.geometry?.coordinates) {
      visit(feature.geometry.coordinates);
    }
  }
  return { minLon, maxLon, minLat, maxLat };
}

function renderTile(features, bounds, z, tx, ty) {
  // Transparent canvas outside campus bounds so it blends cleanly over base map
  const buf = Buffer.alloc(RENDER_SIZE * RENDER_SIZE * 4);

  const originX = tx * TILE_SIZE;
  const originY = ty * TILE_SIZE;
  const toLocal = ([lon, lat]) => [
    (lonToWorldX(lon, z) - originX) * SS,
    (latToWorldY(lat, z) - originY) * SS,
  ];

  // Campus ground area
  const padLon = 0.0002;
  const padLat = 0.00015;
  const campusGround = [
    toLocal([bounds.minLon - padLon, bounds.maxLat + padLat]),
    toLocal([bounds.maxLon + padLon, bounds.maxLat + padLat]),
    toLocal([bounds.maxLon + padLon, bounds.minLat - padLat]),
    toLocal([bounds.minLon - padLon, bounds.minLat - padLat]),
  ];
  fillPolygon(buf, [campusGround], [231, 243, 234, 235]);

  const zoomScale = Math.pow(2, z - 17);
  const roadCasingWidth = Math.max(3, 7 * zoomScale) * SS;
  const roadInnerWidth = Math.max(1.5, 4.2 * zoomScale) * SS;
  const borderWidth = Math.max(1, 1.5 * zoomScale) * SS;

  // Draw roads first (LineString)
  for (const feature of features) {
    if (feature.geometry?.type !== "LineString") continue;
    const pts = feature.geometry.coordinates.map(toLocal);
    for (let i = 0; i + 1 < pts.length; i++) {
      drawThickLine(buf, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], roadCasingWidth, [255, 255, 255, 235]);
    }
    for (let i = 0; i + 1 < pts.length; i++) {
      drawThickLine(buf, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], roadInnerWidth, [196, 154, 108, 255]);
    }
  }

  // Draw buildings (Polygon)
  for (const feature of features) {
    if (feature.geometry?.type !== "Polygon") continue;
    const rings = feature.geometry.coordinates.map((ring) => ring.map(toLocal));
    const fillColor = parseColor(feature.properties?.fill, [120, 169, 237, 255]);
    const tintedFill = [fillColor[0], fillColor[1], fillColor[2], 215];
    fillPolygon(buf, rings, tintedFill);

    for (const ring of rings) {
      for (let i = 0; i + 1 < ring.length; i++) {
        drawThickLine(buf, ring[i][0], ring[i][1], ring[i + 1][0], ring[i + 1][1], borderWidth, [255, 255, 255, 240]);
      }
    }
  }

  const downsampled = downsample2x(buf);
  return encodePNG(downsampled, TILE_SIZE, TILE_SIZE);
}

function main() {
  const geojson = JSON.parse(fs.readFileSync(INPUT_GEOJSON, "utf8"));
  const features = geojson.features || [];
  const bounds = getBounds(features);

  fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });
  let totalTiles = 0;
  const samplePaths = [];

  for (let z = MIN_ZOOM; z <= MAX_ZOOM; z++) {
    const xMin = Math.floor(lonToWorldX(bounds.minLon, z) / TILE_SIZE);
    const xMax = Math.floor(lonToWorldX(bounds.maxLon, z) / TILE_SIZE);
    const yMin = Math.floor(latToWorldY(bounds.maxLat, z) / TILE_SIZE);
    const yMax = Math.floor(latToWorldY(bounds.minLat, z) / TILE_SIZE);

    let zoomCount = 0;
    for (let x = xMin; x <= xMax; x++) {
      const dir = path.join(OUTPUT_DIR, String(z), String(x));
      fs.mkdirSync(dir, { recursive: true });
      for (let y = yMin; y <= yMax; y++) {
        const png = renderTile(features, bounds, z, x, y);
        const filePath = path.join(dir, `${y}.png`);
        fs.writeFileSync(filePath, png);
        zoomCount++;
        totalTiles++;
        if (x === Math.floor((xMin + xMax) / 2) && y === Math.floor((yMin + yMax) / 2)) {
          samplePaths.push(`${z}/${x}/${y}.png`);
        }
      }
    }
    console.log(`Zoom ${z}: x[${xMin}..${xMax}] y[${yMin}..${yMax}] -> ${zoomCount} tile`);
  }

  console.log(`\nSelesai! Total ${totalTiles} tile piramida dibuat di folder tiles/{z}/{x}/{y}.png`);
  console.log("Contoh tile untuk pengujian curl:");
  samplePaths.forEach((p) => console.log(`  https://bagus0630.github.io/geojson/tiles/${p}`));
}

main();
