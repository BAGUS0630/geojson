import json
import sys
from pathlib import Path

import mapbox_vector_tile
import mercantile
from shapely.geometry import box, shape

INPUT_GEOJSON = Path(__file__).parent / "Mapspedia.geojson"
OUTPUT_DIR = Path(__file__).parent / "tiles"
TILEJSON_PATH = Path(__file__).parent / "tiles.json"
BASE_URL = "https://bagus0630.github.io/geojson"


def get_bounds(features):
    xs, ys = [], []

    def visit(coords):
        if isinstance(coords[0], (int, float)):
            xs.append(coords[0])
            ys.append(coords[1])
        else:
            for item in coords:
                visit(item)

    for feature in features:
        geom = feature.get("geometry") or {}
        if "coordinates" in geom:
            visit(geom["coordinates"])
    return min(xs), min(ys), max(xs), max(ys)


def main():
    min_zoom = int(sys.argv[1]) if len(sys.argv) > 1 else 0
    max_zoom = int(sys.argv[2]) if len(sys.argv) > 2 else 20

    geojson = json.loads(INPUT_GEOJSON.read_text(encoding="utf-8"))
    features = geojson.get("features", [])
    min_lon, min_lat, max_lon, max_lat = get_bounds(features)

    prepared = []
    for feature in features:
        geom = shape(feature["geometry"])
        props = {
            k: v
            for k, v in (feature.get("properties") or {}).items()
            if isinstance(v, (str, int, float, bool))
        }
        prepared.append((geom, props))

    total_tiles = 0
    for z in range(min_zoom, max_zoom + 1):
        tiles = list(mercantile.tiles(min_lon, min_lat, max_lon, max_lat, zooms=z))
        zoom_count = 0
        for tile in tiles:
            b = mercantile.bounds(tile)
            tile_box = box(b.west, b.south, b.east, b.north)
            layer_features = []
            for geom, props in prepared:
                if not geom.intersects(tile_box):
                    continue
                clipped = geom.intersection(tile_box)
                if clipped.is_empty:
                    continue
                layer_features.append({"geometry": clipped, "properties": props})

            if not layer_features:
                continue

            pbf_bytes = mapbox_vector_tile.encode(
                {"name": "kampus", "features": layer_features},
                default_options={
                    "quantize_bounds": (b.west, b.south, b.east, b.north),
                    "y_coord_down": True,
                },
            )
            out_path = OUTPUT_DIR / str(tile.z) / str(tile.x) / f"{tile.y}.pbf"
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_bytes(pbf_bytes)
            zoom_count += 1
            total_tiles += 1

        print(f"Zoom {z:2d}: {zoom_count} tile (.pbf)")

    tilejson = {
        "tilejson": "2.2.0",
        "name": "Mapspedia Kampus VMT",
        "description": f"Vector Map Tile piramida tiles/{{z}}/{{x}}/{{y}}.pbf (z = {min_zoom}-{max_zoom}) dari Mapspedia.geojson.",
        "version": "1.0.0",
        "scheme": "xyz",
        "tiles": [f"{BASE_URL}/tiles/{{z}}/{{x}}/{{y}}.pbf"],
        "minzoom": min_zoom,
        "maxzoom": max_zoom,
        "bounds": [round(min_lon, 6), round(min_lat, 6), round(max_lon, 6), round(max_lat, 6)],
        "center": [round((min_lon + max_lon) / 2, 6), round((min_lat + max_lat) / 2, 6), 17],
        "vector_layers": [
            {
                "id": "kampus",
                "description": "Gedung, jalur jalan, dan titik kampus dari Mapspedia.geojson",
                "minzoom": min_zoom,
                "maxzoom": max_zoom,
                "fields": {
                    "Gedung": "String",
                    "nama": "String",
                    "kategori": "String",
                    "tipe": "String",
                    "fill": "String",
                    "deskripsi": "String",
                },
            }
        ],
    }
    TILEJSON_PATH.write_text(json.dumps(tilejson, indent=2) + "\n", encoding="utf-8")
    print(f"Selesai: {total_tiles} tile .pbf dan tiles.json dibuat.")


if __name__ == "__main__":
    main()
