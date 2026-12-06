import json

with open("Mapspedia.geojson", encoding="utf-8") as f:
    data = json.load(f)

with open("Map_features.json", "w", encoding="utf-8") as f:
    json.dump(data["features"], f, ensure_ascii=False)

print("Selesai:", len(data["features"]), "fitur")